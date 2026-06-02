from datetime import datetime, timezone

from flask import Blueprint, jsonify, request
from postgrest.exceptions import APIError
from werkzeug.security import check_password_hash, generate_password_hash

from middleware.auth import require_auth
from utils.account import (
  REACTIVATION_WINDOW_DAYS,
  can_reactivate,
  is_deactivated,
  is_profile_active,
  reactivation_payload,
  safe_profile
)
from utils.constants import SRI_LANKAN_DISTRICTS
from utils.jwt_utils import create_access_token
from utils.supabase_client import get_supabase_admin
from utils.validators import (
  is_valid_district,
  is_valid_email,
  is_valid_full_name,
  is_valid_password,
  is_valid_role
)

auth_bp = Blueprint('auth', __name__)

MIGRATION_HINT = (
  'Run migrations/add_account_deactivation.sql in Supabase SQL Editor '
  '(adds is_active and deactivated_at columns to profiles).'
)


def _schema_migration_error(err):
  msg = str(err).lower()
  if 'pgrst204' in msg or 'is_active' in msg or 'deactivated_at' in msg:
    return jsonify({'error': MIGRATION_HINT}), 503
  return None


def _find_profile_by_email(admin, email):
  result = admin.table('profiles').select('*').eq('email', email).execute()
  if result.data:
    return result.data[0]
  return None


@auth_bp.route('/register', methods=['POST'])
def register():
  data = request.get_json() or {}

  full_name = (data.get('full_name') or '').strip()
  email = (data.get('email') or '').strip().lower()
  password = data.get('password') or ''
  district = data.get('district') or ''
  role = (data.get('role') or '').lower()

  if not is_valid_full_name(full_name):
    return jsonify({'error': 'Full name is required (min 2 characters)'}), 400
  if not is_valid_email(email):
    return jsonify({'error': 'Valid email is required'}), 400
  if not is_valid_password(password):
    return jsonify({'error': 'Password must be at least 8 characters'}), 400
  if not is_valid_district(district):
    return jsonify({'error': 'Please select a valid Sri Lankan district'}), 400
  if not is_valid_role(role):
    return jsonify({'error': 'Role must be customer or photographer'}), 400

  admin = get_supabase_admin()

  if _find_profile_by_email(admin, email):
    return jsonify({'error': 'Email is already registered'}), 400

  try:
    auth_response = admin.auth.admin.create_user({
      'email': email,
      'password': password,
      'email_confirm': True
    })

    if not auth_response.user:
      return jsonify({'error': 'Registration failed. Email may already be registered.'}), 400

    user_id = auth_response.user.id
    password_hash = generate_password_hash(password)

    admin.table('profiles').insert({
      'id': user_id,
      'email': email,
      'password_hash': password_hash,
      'full_name': full_name,
      'role': role,
      'district': district,
      'bio': '',
      'profile_image_url': '',
      'average_rating': 5.0,
      'is_active': True,
      'deactivated_at': None
    }).execute()

    return jsonify({
      'message': 'Registration successful. Please log in.',
      'user_id': user_id
    }), 201

  except Exception as e:
    error_msg = str(e).lower()
    if 'already registered' in error_msg or 'already exists' in error_msg or 'duplicate' in error_msg:
      return jsonify({'error': 'Email is already registered'}), 400
    return jsonify({'error': f'Registration failed: {str(e)}'}), 400


@auth_bp.route('/login', methods=['POST'])
def login():
  data = request.get_json() or {}

  email = (data.get('email') or '').strip().lower()
  password = data.get('password') or ''

  if not is_valid_email(email):
    return jsonify({'error': 'Valid email is required'}), 400
  if not password:
    return jsonify({'error': 'Password is required'}), 400

  admin = get_supabase_admin()

  try:
    profile = _find_profile_by_email(admin, email)
    if not profile:
      return jsonify({'error': 'Invalid email or password'}), 401

    password_hash = profile.get('password_hash')
    if not password_hash or not check_password_hash(password_hash, password):
      return jsonify({'error': 'Invalid email or password'}), 401

    if is_deactivated(profile):
      if can_reactivate(profile):
        return jsonify({
          'requires_reactivation': True,
          'message': 'Your account is deactivated. You can reactivate it within 30 days of deactivation.',
          **reactivation_payload(profile),
          'user': {
            'id': profile['id'],
            'email': email,
            'role': profile['role'],
            'full_name': profile.get('full_name')
          }
        }), 200

      return jsonify({
        'error': f'Your account was deactivated more than {REACTIVATION_WINDOW_DAYS} days ago and can no longer be reactivated. Please contact support or register a new account.'
      }), 403

    token = create_access_token(profile['id'], email, profile['role'])

    return jsonify({
      'token': token,
      'user': {
        'id': profile['id'],
        'email': email,
        **safe_profile(profile)
      }
    })

  except Exception as e:
    return jsonify({'error': f'Login failed: {str(e)}'}), 401


@auth_bp.route('/reactivate', methods=['POST'])
def reactivate_account():
  data = request.get_json() or {}

  email = (data.get('email') or '').strip().lower()
  password = data.get('password') or ''

  if not is_valid_email(email):
    return jsonify({'error': 'Valid email is required'}), 400
  if not password:
    return jsonify({'error': 'Password is required'}), 400

  admin = get_supabase_admin()

  profile = _find_profile_by_email(admin, email)
  if not profile:
    return jsonify({'error': 'Invalid email or password'}), 401

  password_hash = profile.get('password_hash')
  if not password_hash or not check_password_hash(password_hash, password):
    return jsonify({'error': 'Invalid email or password'}), 401

  if not is_deactivated(profile):
    return jsonify({'error': 'This account is already active'}), 400

  if not can_reactivate(profile):
    return jsonify({
      'error': f'Reactivation period has expired ({REACTIVATION_WINDOW_DAYS} days). This account can no longer be restored.'
    }), 403

  try:
    result = admin.table('profiles').update({
      'is_active': True,
      'deactivated_at': None
    }).eq('id', profile['id']).execute()
  except APIError as e:
    migration_resp = _schema_migration_error(e)
    if migration_resp:
      return migration_resp
    return jsonify({'error': f'Reactivation failed: {str(e)}'}), 500

  updated = result.data[0] if result.data else {**profile, 'is_active': True, 'deactivated_at': None}
  token = create_access_token(updated['id'], email, updated['role'])

  return jsonify({
    'message': 'Account reactivated successfully.',
    'token': token,
    'user': {
      'id': updated['id'],
      'email': email,
      **safe_profile(updated)
    }
  })


@auth_bp.route('/deactivate', methods=['POST'])
@require_auth
def deactivate_account():
  user = request.current_user

  if is_deactivated(user):
    return jsonify({'error': 'Account is already deactivated'}), 400

  admin = get_supabase_admin()
  now = datetime.now(timezone.utc).isoformat()

  try:
    admin.table('profiles').update({
      'is_active': False,
      'deactivated_at': now
    }).eq('id', user['id']).execute()
  except APIError as e:
    migration_resp = _schema_migration_error(e)
    if migration_resp:
      return migration_resp
    return jsonify({'error': f'Deactivation failed: {str(e)}'}), 500

  return jsonify({
    'message': 'Account deactivated. You can reactivate within 30 days by signing in again.',
    'deactivated_at': now,
    'reactivation_window_days': REACTIVATION_WINDOW_DAYS
  })


@auth_bp.route('/logout', methods=['POST'])
@require_auth
def logout():
  return jsonify({'message': 'Logged out successfully'})


@auth_bp.route('/me', methods=['GET'])
@require_auth
def me():
  return jsonify({'user': safe_profile(request.current_user)})


@auth_bp.route('/districts', methods=['GET'])
def districts():
  return jsonify({'districts': SRI_LANKAN_DISTRICTS})
