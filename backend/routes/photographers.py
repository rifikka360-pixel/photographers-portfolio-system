from datetime import date, datetime

from flask import Blueprint, jsonify, request

from middleware.auth import require_auth, require_role
from utils.constants import (
  ALLOWED_IMAGE_EXTENSIONS,
  PHOTOGRAPHIC_FEATURES,
  SPECIALTIES,
  STUDIO_TYPES,
  VALID_FEATURE_KEYS,
  VALID_SORTS,
  VALID_SPECIALTIES,
  VALID_STUDIO_TYPES,
)
from utils.account import is_profile_active
from utils.supabase_client import get_supabase, get_supabase_admin
from utils.validators import is_positive_price, is_valid_district, is_valid_full_name

photographers_public_bp = Blueprint('photographers_public', __name__)
photographer_protected_bp = Blueprint('photographer_protected', __name__)


def _safe_table_query(supabase, table, **kwargs):
  try:
    query = supabase.table(table).select(kwargs.get('select', '*'))
    for key, value in kwargs.items():
      if key == 'select':
        continue
      if key == 'eq':
        for col, val in value.items():
          query = query.eq(col, val)
      elif key == 'in_':
        for col, val in value.items():
          query = query.in_(col, val)
    if kwargs.get('order'):
      col, desc = kwargs['order']
      query = query.order(col, desc=desc)
    if kwargs.get('limit'):
      query = query.limit(kwargs['limit'])
    return query.execute().data or []
  except Exception:
    return []


def _get_all_features_map(supabase):
  rows = _safe_table_query(supabase, 'photographer_features')
  features_map = {}
  for row in rows:
    pid = row['photographer_id']
    features_map.setdefault(pid, []).append(row['feature_key'])
  return features_map


def _get_blocked_dates_map(supabase):
  rows = _safe_table_query(supabase, 'photographer_blocked_dates')
  blocked_map = {}
  for row in rows:
    pid = row['photographer_id']
    blocked_map.setdefault(pid, []).append(row['blocked_date'])
  return blocked_map


def _get_booked_dates_map(supabase, photographer_ids):
  if not photographer_ids:
    return {}
  rows = _safe_table_query(
    supabase,
    'bookings',
    select='photographer_id, event_date, status'
  )
  booked_map = {}
  for row in rows:
    if row.get('status') not in ('Confirmed', 'Pending'):
      continue
    pid = row['photographer_id']
    if photographer_ids and pid not in photographer_ids:
      continue
    booked_map.setdefault(pid, []).append(row['event_date'])
  return booked_map


def _is_available_on_date(profile_id, target_date, blocked_map, booked_map):
  if not target_date:
    return True
  blocked = blocked_map.get(profile_id, [])
  booked = booked_map.get(profile_id, [])
  return target_date not in blocked and target_date not in booked


def _build_photographer_card(profile, packages, portfolio, bookings, features=None):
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
    'is_active': is_profile_active(profile),
    'features': features or [],
    'specialty': profile.get('specialty') or '',
    'studio_type': profile.get('studio_type') or '',
    'has_studio': bool(profile.get('has_studio')),
    'years_experience': int(profile.get('years_experience') or 0),
  }


def _parse_feature_list(raw):
  if not raw:
    return []
  return [f.strip() for f in raw.split(',') if f.strip() in VALID_FEATURE_KEYS]


def _parse_float_param(name, default=None):
  raw = request.args.get(name, '').strip()
  if not raw:
    return default
  try:
    return float(raw)
  except (TypeError, ValueError):
    return default


@photographers_public_bp.route('/filters', methods=['GET'])
def get_filter_options():
  return jsonify({
    'features': PHOTOGRAPHIC_FEATURES,
    'specialties': SPECIALTIES,
    'studio_types': STUDIO_TYPES,
    'sorts': [
      {'key': 'high_ranking', 'label': 'Top Rated'},
      {'key': 'cheapest', 'label': 'Best Price'},
      {'key': 'most_preferred', 'label': 'Most Booked'},
      {'key': 'most_experienced', 'label': 'Most Experienced'},
      {'key': 'newest', 'label': 'Newest'},
    ]
  })


@photographers_public_bp.route('/search', methods=['GET'])
def search_photographers():
  district = request.args.get('district', '').strip()
  sort = request.args.get('sort', 'high_ranking').strip()
  query_text = request.args.get('q', '').strip().lower()
  specialty = request.args.get('specialty', '').strip()
  studio_type = request.args.get('studio_type', '').strip()
  has_studio = request.args.get('has_studio', '').strip().lower()
  available_date = request.args.get('available_date', '').strip()
  requested_features = _parse_feature_list(request.args.get('features', ''))
  price_min = _parse_float_param('price_min')
  price_max = _parse_float_param('price_max')
  min_rating = _parse_float_param('min_rating')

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

  if specialty and specialty not in VALID_SPECIALTIES:
    specialty = ''

  if studio_type and studio_type not in VALID_STUDIO_TYPES:
    studio_type = ''

  if available_date:
    try:
      parsed = datetime.strptime(available_date, '%Y-%m-%d').date()
      if parsed < date.today():
        available_date = ''
    except ValueError:
      available_date = ''

  supabase = get_supabase()

  query = supabase.table('profiles').select('*').eq('role', 'photographer')
  if district:
    query = query.eq('district', district)
  if specialty:
    query = query.eq('specialty', specialty)
  if studio_type:
    query = query.eq('studio_type', studio_type)
  if has_studio == 'true':
    query = query.eq('has_studio', True)

  profiles_result = query.execute()
  photographers = [
    p for p in (profiles_result.data or [])
    if is_profile_active(p)
  ]

  photographer_ids = [p['id'] for p in photographers]
  features_map = _get_all_features_map(supabase)
  blocked_map = _get_blocked_dates_map(supabase)
  booked_map = _get_booked_dates_map(supabase, set(photographer_ids))

  if requested_features:
    photographers = [
      p for p in photographers
      if all(f in features_map.get(p['id'], []) for f in requested_features)
    ]

  if available_date:
    photographers = [
      p for p in photographers
      if _is_available_on_date(p['id'], available_date, blocked_map, booked_map)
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

    card = _build_photographer_card(
      profile, packages, portfolio, bookings,
      features=features_map.get(profile['id'], [])
    )

    if query_text:
      searchable = ' '.join([
        card['full_name'],
        card['bio'],
        card['district'],
        card.get('specialty', ''),
      ]).lower()
      if query_text not in searchable:
        continue

    if price_min is not None:
      if card['starting_from_lkr'] is None or card['starting_from_lkr'] < price_min:
        continue

    if price_max is not None:
      if card['starting_from_lkr'] is None or card['starting_from_lkr'] > price_max:
        continue

    if min_rating is not None and card['average_rating'] < min_rating:
      continue

    cards.append(card)

  if sort == 'cheapest':
    cards.sort(key=lambda x: x['starting_from_lkr'] if x['starting_from_lkr'] is not None else float('inf'))
  elif sort == 'high_ranking':
    cards.sort(key=lambda x: x['average_rating'], reverse=True)
  elif sort == 'most_preferred':
    cards.sort(key=lambda x: x['confirmed_bookings_count'], reverse=True)
  elif sort == 'most_experienced':
    cards.sort(key=lambda x: x['years_experience'], reverse=True)
  elif sort == 'newest':
    cards.sort(key=lambda x: x.get('id', ''), reverse=True)

  total = len(cards)
  start = (page - 1) * limit
  paginated = cards[start:start + limit]

  return jsonify({
    'photographers': paginated,
    'total': total,
    'page': page,
    'limit': limit,
    'has_more': start + limit < total,
    'filters_applied': {
      'district': district or None,
      'q': query_text or None,
      'features': requested_features or None,
      'available_date': available_date or None,
      'specialty': specialty or None,
      'studio_type': studio_type or None,
      'has_studio': has_studio == 'true' or None,
      'price_min': price_min,
      'price_max': price_max,
      'min_rating': min_rating,
      'sort': sort,
    }
  })


@photographers_public_bp.route('/<photographer_id>', methods=['GET'])
def get_photographer(photographer_id):
  supabase = get_supabase()

  profile = supabase.table('profiles').select('*').eq(
    'id', photographer_id
  ).eq('role', 'photographer').single().execute()

  if not profile.data or not is_profile_active(profile.data):
    return jsonify({'error': 'Photographer not found'}), 404

  features = _safe_table_query(
    supabase,
    'photographer_features',
    eq={'photographer_id': photographer_id}
  )
  feature_keys = [f['feature_key'] for f in features]

  photographer = {
    **profile.data,
    'features': feature_keys,
  }

  return jsonify({'photographer': photographer})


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


@photographers_public_bp.route('/<photographer_id>/availability', methods=['GET'])
def get_photographer_availability(photographer_id):
  supabase = get_supabase()
  blocked = _safe_table_query(
    supabase,
    'photographer_blocked_dates',
    eq={'photographer_id': photographer_id}
  )
  bookings = supabase.table('bookings').select('event_date, status').eq(
    'photographer_id', photographer_id
  ).in_('status', ['Confirmed', 'Pending']).execute().data or []

  unavailable = set(b['blocked_date'] for b in blocked)
  for b in bookings:
    unavailable.add(b['event_date'])

  return jsonify({
    'unavailable_dates': sorted(unavailable)
  })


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

  if 'specialty' in data:
    specialty = (data['specialty'] or '').strip()
    if specialty and specialty not in VALID_SPECIALTIES:
      return jsonify({'error': 'Invalid specialty'}), 400
    updates['specialty'] = specialty

  if 'studio_type' in data:
    studio_type = (data['studio_type'] or '').strip()
    if studio_type and studio_type not in VALID_STUDIO_TYPES:
      return jsonify({'error': 'Invalid studio type'}), 400
    updates['studio_type'] = studio_type

  if 'has_studio' in data:
    updates['has_studio'] = bool(data['has_studio'])

  if 'years_experience' in data:
    try:
      years = max(0, min(50, int(data['years_experience'])))
      updates['years_experience'] = years
    except (TypeError, ValueError):
      return jsonify({'error': 'Invalid years of experience'}), 400

  if not updates:
    return jsonify({'error': 'No valid fields to update'}), 400

  supabase = get_supabase_admin()
  result = supabase.table('profiles').update(updates).eq('id', user['id']).execute()

  return jsonify({'profile': result.data[0] if result.data else updates})


@photographer_protected_bp.route('/features', methods=['GET'])
@require_role('photographer')
def get_own_features():
  supabase = get_supabase()
  rows = _safe_table_query(
    supabase,
    'photographer_features',
    eq={'photographer_id': request.current_user['id']}
  )
  return jsonify({'features': [r['feature_key'] for r in rows]})


@photographer_protected_bp.route('/features', methods=['PUT'])
@require_role('photographer')
def update_features():
  data = request.get_json() or {}
  features = data.get('features', [])

  if not isinstance(features, list):
    return jsonify({'error': 'Features must be a list'}), 400

  valid = [f for f in features if f in VALID_FEATURE_KEYS]
  user_id = request.current_user['id']
  admin = get_supabase_admin()

  try:
    admin.table('photographer_features').delete().eq(
      'photographer_id', user_id
    ).execute()

    if valid:
      admin.table('photographer_features').insert([
        {'photographer_id': user_id, 'feature_key': key}
        for key in valid
      ]).execute()
  except Exception as e:
    return jsonify({'error': f'Failed to update features: {str(e)}'}), 500

  return jsonify({'features': valid})


@photographer_protected_bp.route('/availability', methods=['GET'])
@require_role('photographer')
def get_own_availability():
  supabase = get_supabase()
  rows = _safe_table_query(
    supabase,
    'photographer_blocked_dates',
    eq={'photographer_id': request.current_user['id']},
    order=('blocked_date', False)
  )
  return jsonify({'blocked_dates': [r['blocked_date'] for r in rows]})


@photographer_protected_bp.route('/availability', methods=['PUT'])
@require_role('photographer')
def update_availability():
  data = request.get_json() or {}
  blocked_dates = data.get('blocked_dates', [])

  if not isinstance(blocked_dates, list):
    return jsonify({'error': 'blocked_dates must be a list'}), 400

  valid_dates = []
  today = date.today()
  for d in blocked_dates:
    try:
      parsed = datetime.strptime(str(d), '%Y-%m-%d').date()
      if parsed >= today:
        valid_dates.append(str(parsed))
    except ValueError:
      continue

  user_id = request.current_user['id']
  admin = get_supabase_admin()

  try:
    admin.table('photographer_blocked_dates').delete().eq(
      'photographer_id', user_id
    ).execute()

    if valid_dates:
      admin.table('photographer_blocked_dates').insert([
        {'photographer_id': user_id, 'blocked_date': d}
        for d in valid_dates
      ]).execute()
  except Exception as e:
    return jsonify({'error': f'Failed to update availability: {str(e)}'}), 500

  return jsonify({'blocked_dates': valid_dates})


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
