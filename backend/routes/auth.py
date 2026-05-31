from flask import Blueprint, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

from middleware.auth import require_auth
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
      'average_rating': 5.0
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

    token = create_access_token(profile['id'], email, profile['role'])

    return jsonify({
      'token': token,
      'user': {
        'id': profile['id'],
        'email': email,
        **{k: v for k, v in profile.items() if k != 'password_hash'}
      }
    })

  except Exception as e:
    return jsonify({'error': f'Login failed: {str(e)}'}), 401


@auth_bp.route('/logout', methods=['POST'])
@require_auth
def logout():
  return jsonify({'message': 'Logged out successfully'})


@auth_bp.route('/me', methods=['GET'])
@require_auth
def me():
  user = {k: v for k, v in request.current_user.items() if k != 'password_hash'}
  return jsonify({'user': user})


@auth_bp.route('/districts', methods=['GET'])
def districts():
  return jsonify({'districts': SRI_LANKAN_DISTRICTS})
