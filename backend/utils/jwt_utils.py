import os
from datetime import datetime, timedelta, timezone

import jwt


def create_access_token(user_id, email, role):
  secret = os.environ.get('SECRET_KEY', 'dev-secret-key')
  payload = {
    'sub': user_id,
    'email': email,
    'role': role,
    'exp': datetime.now(timezone.utc) + timedelta(days=7),
    'iat': datetime.now(timezone.utc)
  }
  return jwt.encode(payload, secret, algorithm='HS256')


def decode_access_token(token):
  secret = os.environ.get('SECRET_KEY', 'dev-secret-key')
  return jwt.decode(token, secret, algorithms=['HS256'])
