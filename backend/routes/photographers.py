from flask import Blueprint, jsonify, request

from middleware.auth import require_auth, require_role
from utils.constants import ALLOWED_IMAGE_EXTENSIONS, VALID_SORTS
from utils.account import is_profile_active
from utils.supabase_client import get_supabase, get_supabase_admin
from utils.validators import is_positive_price, is_valid_district, is_valid_full_name

photographers_public_bp = Blueprint('photographers_public', __name__)
photographer_protected_bp = Blueprint('photographer_protected', __name__)


def _build_photographer_card(profile, packages, portfolio, bookings):
  prices = [float(p['price_lkr']) for p in packages if p.get('price_lkr') is not None]
  starting_from = min(prices) if prices else None
  confirmed_count = sum(1 for b in bookings if b.get('status') == 'Confirmed')
  thumbnail = portfolio[0]['image_url'] if portfolio else None

  return {
    'id': profile['id'],
    'full_name': profile['full_name'],
    'district': profile['district'],
    'bio': profile.get('bio') or '',
    'average_rating': float(profile.get('average_rating') or 5.0),
    'starting_from_lkr': starting_from,
    'confirmed_bookings_count': confirmed_count,
    'thumbnail_url': thumbnail,
    'is_active': is_profile_active(profile)
  }


@photographers_public_bp.route('/search', methods=['GET'])
def search_photographers():
  district = request.args.get('district', '').strip()
  sort = request.args.get('sort', 'high_ranking').strip()

  try:
    page = max(1, int(request.args.get('page', 1)))
  except (TypeError, ValueError):
    page = 1

  try:
    limit = min(50, max(1, int(request.args.get('limit', 9))))
  except (TypeError, ValueError):
    limit = 9

  if sort not in VALID_SORTS:
    sort = 'high_ranking'

  supabase = get_supabase()

  query = supabase.table('profiles').select('*').eq('role', 'photographer')
  if district:
    query = query.eq('district', district)

  profiles_result = query.execute()
  photographers = [
    p for p in (profiles_result.data or [])
    if is_profile_active(p)
  ]

  cards = []
  for profile in photographers:
    packages = supabase.table('packages').select('*').eq(
      'photographer_id', profile['id']
    ).execute().data or []

    portfolio = supabase.table('portfolio_images').select('*').eq(
      'photographer_id', profile['id']
    ).order('uploaded_at', desc=False).limit(1).execute().data or []

    bookings = supabase.table('bookings').select('status').eq(
      'photographer_id', profile['id']
    ).execute().data or []

    cards.append(_build_photographer_card(profile, packages, portfolio, bookings))

  if sort == 'cheapest':
    cards.sort(key=lambda x: x['starting_from_lkr'] if x['starting_from_lkr'] is not None else float('inf'))
  elif sort == 'high_ranking':
    cards.sort(key=lambda x: x['average_rating'], reverse=True)
  elif sort == 'most_preferred':
    cards.sort(key=lambda x: x['confirmed_bookings_count'], reverse=True)

  total = len(cards)
  start = (page - 1) * limit
  paginated = cards[start:start + limit]

  return jsonify({
    'photographers': paginated,
    'total': total,
    'page': page,
    'limit': limit,
    'has_more': start + limit < total
  })


@photographers_public_bp.route('/<photographer_id>', methods=['GET'])
def get_photographer(photographer_id):
  supabase = get_supabase()

  profile = supabase.table('profiles').select('*').eq(
    'id', photographer_id
  ).eq('role', 'photographer').single().execute()

  if not profile.data or not is_profile_active(profile.data):
    return jsonify({'error': 'Photographer not found'}), 404

  return jsonify({'photographer': profile.data})


@photographers_public_bp.route('/<photographer_id>/packages', methods=['GET'])
def get_photographer_packages(photographer_id):
  supabase = get_supabase()

  packages = supabase.table('packages').select('*').eq(
    'photographer_id', photographer_id
  ).order('price_lkr').execute()

  return jsonify({'packages': packages.data or []})


@photographers_public_bp.route('/<photographer_id>/portfolio', methods=['GET'])
def get_photographer_portfolio(photographer_id):
  supabase = get_supabase()

  images = supabase.table('portfolio_images').select('*').eq(
    'photographer_id', photographer_id
  ).order('uploaded_at', desc=True).execute()

  return jsonify({'images': images.data or []})


@photographer_protected_bp.route('/profile', methods=['PUT'])
@require_role('photographer')
def update_profile():
  data = request.get_json() or {}
  user = request.current_user

  updates = {}

  if 'full_name' in data:
    if not is_valid_full_name(data['full_name']):
      return jsonify({'error': 'Full name is required'}), 400
    updates['full_name'] = data['full_name'].strip()

  if 'bio' in data:
    updates['bio'] = (data['bio'] or '').strip()

  if 'district' in data:
    if not is_valid_district(data['district']):
      return jsonify({'error': 'Invalid district'}), 400
    updates['district'] = data['district']

  if not updates:
    return jsonify({'error': 'No valid fields to update'}), 400

  supabase = get_supabase_admin()
  result = supabase.table('profiles').update(updates).eq('id', user['id']).execute()

  return jsonify({'profile': result.data[0] if result.data else updates})


@photographer_protected_bp.route('/profile/photo', methods=['POST'])
@require_role('photographer')
def upload_profile_photo():
  if 'image' not in request.files and 'photo' not in request.files:
    return jsonify({'error': 'No image file provided'}), 400

  file = request.files.get('image') or request.files.get('photo')
  if not file or not file.filename:
    return jsonify({'error': 'No image file provided'}), 400

  ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
  if ext not in ALLOWED_IMAGE_EXTENSIONS:
    return jsonify({'error': f'Invalid file type. Allowed: {", ".join(ALLOWED_IMAGE_EXTENSIONS)}'}), 400

  user_id = request.current_user['id']
  admin = get_supabase_admin()
  path = f'{user_id}/profile.{ext}'
  file_bytes = file.read()

  try:
    admin.storage.from_('portfolio-images').upload(
      path,
      file_bytes,
      {'content-type': file.content_type or f'image/{ext}', 'upsert': 'true'}
    )
  except Exception as e:
    return jsonify({'error': f'Upload failed: {str(e)}'}), 500

  public_url = admin.storage.from_('portfolio-images').get_public_url(path)

  result = admin.table('profiles').update({
    'profile_image_url': public_url
  }).eq('id', user_id).execute()

  return jsonify({
    'profile_image_url': public_url,
    'profile': result.data[0] if result.data else {'profile_image_url': public_url}
  })


@photographer_protected_bp.route('/profile/photo', methods=['DELETE'])
@require_role('photographer')
def delete_profile_photo():
  user_id = request.current_user['id']
  admin = get_supabase_admin()

  profile = admin.table('profiles').select('profile_image_url').eq(
    'id', user_id
  ).single().execute()

  image_url = (profile.data or {}).get('profile_image_url') or ''
  if image_url:
    try:
      marker = '/portfolio-images/'
      if marker in image_url:
        storage_path = image_url.split(marker, 1)[1].split('?')[0]
        admin.storage.from_('portfolio-images').remove([storage_path])
    except Exception:
      pass

  admin.table('profiles').update({'profile_image_url': ''}).eq('id', user_id).execute()

  return jsonify({'message': 'Profile photo removed', 'profile_image_url': ''})


@photographer_protected_bp.route('/portfolio', methods=['GET'])
@require_role('photographer')
def list_own_portfolio():
  supabase = get_supabase()
  images = supabase.table('portfolio_images').select('*').eq(
    'photographer_id', request.current_user['id']
  ).order('uploaded_at', desc=True).execute()

  return jsonify({'images': images.data or []})


@photographer_protected_bp.route('/portfolio/upload', methods=['POST'])
@require_role('photographer')
def upload_portfolio():
  if 'images' not in request.files and 'image' not in request.files:
    return jsonify({'error': 'No image file provided'}), 400

  files = request.files.getlist('images') or request.files.getlist('image')
  if not files:
    file = request.files.get('image') or request.files.get('images')
    files = [file] if file else []

  user_id = request.current_user['id']
  admin = get_supabase_admin()
  uploaded = []

  for file in files:
    if not file or not file.filename:
      continue

    ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
      return jsonify({'error': f'Invalid file type. Allowed: {", ".join(ALLOWED_IMAGE_EXTENSIONS)}'}), 400

    import uuid
    path = f'{user_id}/{uuid.uuid4()}.{ext}'
    file_bytes = file.read()

    try:
      admin.storage.from_('portfolio-images').upload(
        path,
        file_bytes,
        {'content-type': file.content_type or f'image/{ext}'}
      )
    except Exception as e:
      if 'already exists' not in str(e).lower():
        return jsonify({'error': f'Upload failed: {str(e)}'}), 500

    public_url = admin.storage.from_('portfolio-images').get_public_url(path)

    result = admin.table('portfolio_images').insert({
      'photographer_id': user_id,
      'image_url': public_url
    }).execute()

    if result.data:
      uploaded.append(result.data[0])

  if not uploaded:
    return jsonify({'error': 'No valid images uploaded'}), 400

  return jsonify({'images': uploaded}), 201


@photographer_protected_bp.route('/portfolio/<int:image_id>', methods=['DELETE'])
@require_role('photographer')
def delete_portfolio_image(image_id):
  supabase = get_supabase_admin()
  user_id = request.current_user['id']

  image = supabase.table('portfolio_images').select('*').eq(
    'id', image_id
  ).eq('photographer_id', user_id).single().execute()

  if not image.data:
    return jsonify({'error': 'Image not found'}), 404

  supabase.table('portfolio_images').delete().eq('id', image_id).execute()

  return jsonify({'message': 'Image deleted'})


@photographer_protected_bp.route('/packages', methods=['GET'])
@require_role('photographer')
def list_own_packages():
  supabase = get_supabase()
  packages = supabase.table('packages').select('*').eq(
    'photographer_id', request.current_user['id']
  ).order('price_lkr').execute()

  return jsonify({'packages': packages.data or []})


@photographer_protected_bp.route('/packages', methods=['POST'])
@require_role('photographer')
def create_package():
  data = request.get_json() or {}

  package_name = (data.get('package_name') or '').strip()
  description = (data.get('description') or '').strip()
  price_lkr = data.get('price_lkr')

  if not package_name:
    return jsonify({'error': 'Package name is required'}), 400
  if not is_positive_price(price_lkr):
    return jsonify({'error': 'Price must be a positive number'}), 400

  supabase = get_supabase_admin()
  result = supabase.table('packages').insert({
    'photographer_id': request.current_user['id'],
    'package_name': package_name,
    'description': description,
    'price_lkr': float(price_lkr)
  }).execute()

  return jsonify({'package': result.data[0]}), 201


@photographer_protected_bp.route('/packages/<int:package_id>', methods=['PUT'])
@require_role('photographer')
def update_package(package_id):
  data = request.get_json() or {}
  user_id = request.current_user['id']
  supabase = get_supabase_admin()

  existing = supabase.table('packages').select('*').eq(
    'id', package_id
  ).eq('photographer_id', user_id).single().execute()

  if not existing.data:
    return jsonify({'error': 'Package not found'}), 404

  updates = {}
  if 'package_name' in data:
    name = (data['package_name'] or '').strip()
    if not name:
      return jsonify({'error': 'Package name cannot be empty'}), 400
    updates['package_name'] = name
  if 'description' in data:
    updates['description'] = (data['description'] or '').strip()
  if 'price_lkr' in data:
    if not is_positive_price(data['price_lkr']):
      return jsonify({'error': 'Price must be a positive number'}), 400
    updates['price_lkr'] = float(data['price_lkr'])

  result = supabase.table('packages').update(updates).eq('id', package_id).execute()
  return jsonify({'package': result.data[0]})


@photographer_protected_bp.route('/packages/<int:package_id>', methods=['DELETE'])
@require_role('photographer')
def delete_package(package_id):
  supabase = get_supabase_admin()
  user_id = request.current_user['id']

  existing = supabase.table('packages').select('*').eq(
    'id', package_id
  ).eq('photographer_id', user_id).single().execute()

  if not existing.data:
    return jsonify({'error': 'Package not found'}), 404

  supabase.table('packages').delete().eq('id', package_id).execute()
  return jsonify({'message': 'Package deleted'})
