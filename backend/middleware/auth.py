from functools import wraps

from flask import jsonify, request

from utils.account import is_profile_active
from utils.jwt_utils import decode_access_token
from utils.supabase_client import get_supabase_admin


def get_token_from_request():
  auth_header = request.headers.get('Authorization', '')
  if auth_header.startswith('Bearer '):
    return auth_header[7:]
  return request.cookies.get('token')


def get_current_user():
  token = get_token_from_request()
  if not token:
    return None

  try:
    payload = decode_access_token(token)
    user_id = payload.get('sub')
    if not user_id:
      return None

    admin = get_supabase_admin()
    profile = admin.table('profiles').select('*').eq('id', user_id).single().execute()
    if not profile.data:
      return None

    if not is_profile_active(profile.data):
      return None

    return {
      'id': user_id,
      'email': payload.get('email') or profile.data.get('email'),
      **profile.data
    }
  except Exception:
    return None


def require_auth(f):
  @wraps(f)
  def decorated(*args, **kwargs):
    user = get_current_user()
    if not user:
      return jsonify({'error': 'Authentication required'}), 401
    request.current_user = user
    return f(*args, **kwargs)
  return decorated


def require_role(role):
  def decorator(f):
    @wraps(f)
    @require_auth
    def decorated(*args, **kwargs):
      if request.current_user.get('role') != role:
        return jsonify({'error': f'Access denied. {role} role required.'}), 403
      return f(*args, **kwargs)
    return decorated
  return decorator
