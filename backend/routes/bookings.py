from flask import Blueprint, jsonify, request

from middleware.auth import require_role
from utils.account import is_profile_active
from utils.supabase_client import get_supabase_admin
from utils.validators import is_future_or_today, is_valid_district, is_valid_full_name

bookings_bp = Blueprint('bookings', __name__)


def _enrich_booking(supabase, booking):
  customer = supabase.table('profiles').select('full_name, district').eq(
    'id', booking['customer_id']
  ).single().execute()

  photographer = supabase.table('profiles').select(
    'full_name, district, profile_image_url'
  ).eq('id', booking['photographer_id']).single().execute()

  package = supabase.table('packages').select('package_name, price_lkr').eq(
    'id', booking['package_id']
  ).single().execute()

  return {
    **booking,
    'customer_name': customer.data['full_name'] if customer.data else 'Unknown',
    'customer_district': customer.data['district'] if customer.data else '',
    'photographer_name': photographer.data['full_name'] if photographer.data else 'Unknown',
    'photographer_district': photographer.data['district'] if photographer.data else '',
    'photographer_profile_image_url': (
      photographer.data.get('profile_image_url') or '' if photographer.data else ''
    ),
    'package_name': package.data['package_name'] if package.data else 'Unknown',
    'price_lkr': float(package.data['price_lkr']) if package.data else 0
  }


@bookings_bp.route('/bookings', methods=['POST'])
@require_role('customer')
def create_booking():
  data = request.get_json() or {}
  user = request.current_user

  photographer_id = data.get('photographer_id')
  package_id = data.get('package_id')
  event_date = data.get('event_date')

  if not photographer_id or not package_id or not event_date:
    return jsonify({'error': 'photographer_id, package_id, and event_date are required'}), 400

  if not is_future_or_today(event_date):
    return jsonify({'error': 'Event date must be today or in the future'}), 400

  supabase = get_supabase_admin()

  photographer = supabase.table('profiles').select('id, is_active').eq(
    'id', photographer_id
  ).eq('role', 'photographer').single().execute()

  if not photographer.data or not is_profile_active(photographer.data):
    return jsonify({'error': 'Photographer not found or unavailable'}), 404

  package = supabase.table('packages').select('*').eq(
    'id', package_id
  ).eq('photographer_id', photographer_id).single().execute()

  if not package.data:
    return jsonify({'error': 'Package does not belong to this photographer'}), 400

  existing = supabase.table('bookings').select('id').eq(
    'customer_id', user['id']
  ).eq('photographer_id', photographer_id).eq('event_date', event_date).neq(
    'status', 'Declined'
  ).execute()

  if existing.data:
    return jsonify({'error': 'You already have a booking with this photographer on this date'}), 400

  result = supabase.table('bookings').insert({
    'customer_id': user['id'],
    'photographer_id': photographer_id,
    'package_id': package_id,
    'event_date': event_date,
    'status': 'Pending'
  }).execute()

  booking = _enrich_booking(supabase, result.data[0])
  return jsonify({'booking': booking}), 201


@bookings_bp.route('/customer/bookings', methods=['GET'])
@require_role('customer')
def customer_bookings():
  supabase = get_supabase_admin()
  bookings = supabase.table('bookings').select('*').eq(
    'customer_id', request.current_user['id']
  ).order('event_date', desc=True).execute()

  enriched = [_enrich_booking(supabase, b) for b in (bookings.data or [])]
  return jsonify({'bookings': enriched})


@bookings_bp.route('/photographer/bookings', methods=['GET'])
@require_role('photographer')
def photographer_bookings():
  supabase = get_supabase_admin()
  bookings = supabase.table('bookings').select('*').eq(
    'photographer_id', request.current_user['id']
  ).order('event_date', desc=True).execute()

  enriched = [_enrich_booking(supabase, b) for b in (bookings.data or [])]
  return jsonify({'bookings': enriched})


@bookings_bp.route('/bookings/<int:booking_id>/accept', methods=['PUT'])
@require_role('photographer')
def accept_booking(booking_id):
  return _update_booking_status(booking_id, 'Confirmed')


@bookings_bp.route('/bookings/<int:booking_id>/decline', methods=['PUT'])
@require_role('photographer')
def decline_booking(booking_id):
  return _update_booking_status(booking_id, 'Declined')


def _update_booking_status(booking_id, status):
  supabase = get_supabase_admin()
  user_id = request.current_user['id']

  booking = supabase.table('bookings').select('*').eq(
    'id', booking_id
  ).eq('photographer_id', user_id).single().execute()

  if not booking.data:
    return jsonify({'error': 'Booking not found'}), 404

  if booking.data['status'] != 'Pending':
    return jsonify({'error': f'Booking is already {booking.data["status"]}'}), 400

  result = supabase.table('bookings').update({'status': status}).eq('id', booking_id).execute()
  enriched = _enrich_booking(supabase, result.data[0])
  return jsonify({'booking': enriched})


@bookings_bp.route('/customer/profile', methods=['PUT'])
@require_role('customer')
def update_customer_profile():
  data = request.get_json() or {}
  user = request.current_user

  updates = {}

  if 'full_name' in data:
    if not is_valid_full_name(data['full_name']):
      return jsonify({'error': 'Full name is required (min 2 characters)'}), 400
    updates['full_name'] = data['full_name'].strip()

  if 'district' in data:
    if not is_valid_district(data['district']):
      return jsonify({'error': 'Please select a valid Sri Lankan district'}), 400
    updates['district'] = data['district']

  if not updates:
    return jsonify({'error': 'No valid fields to update'}), 400

  supabase = get_supabase_admin()
  result = supabase.table('profiles').update(updates).eq('id', user['id']).execute()

  profile = result.data[0] if result.data else {**user, **updates}
  safe_profile = {k: v for k, v in profile.items() if k != 'password_hash'}

  return jsonify({'profile': safe_profile})
