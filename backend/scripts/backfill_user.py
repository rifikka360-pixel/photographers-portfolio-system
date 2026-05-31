#!/usr/bin/env python3
"""Backfill email + password_hash for users registered before the auth migration."""

import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, BACKEND_DIR)

from dotenv import load_dotenv
from werkzeug.security import generate_password_hash

load_dotenv(os.path.join(BACKEND_DIR, '.env'))

from utils.supabase_client import get_supabase_admin


def backfill_user(email, password):
  admin = get_supabase_admin()
  users = admin.auth.admin.list_users()
  uid = next((u.id for u in users if u.email == email.lower()), None)

  if not uid:
    print(f'No auth user found for {email}')
    return False

  profile = admin.table('profiles').select('id, email').eq('id', uid).execute()
  if not profile.data:
    print(f'No profile found for {email}')
    return False

  admin.table('profiles').update({
    'email': email.lower(),
    'password_hash': generate_password_hash(password)
  }).eq('id', uid).execute()

  print(f'Backfilled {email} successfully')
  return True


if __name__ == '__main__':
  if len(sys.argv) != 3:
    print('Usage: python scripts/backfill_user.py email@example.com YourPassword')
    sys.exit(1)

  backfill_user(sys.argv[1], sys.argv[2])
