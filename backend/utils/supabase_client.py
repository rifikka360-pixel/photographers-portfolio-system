import os

from supabase import create_client, Client


_supabase: Client | None = None
_supabase_admin: Client | None = None


def get_supabase() -> Client:
  global _supabase
  if _supabase is None:
    url = os.environ.get('SUPABASE_URL')
    key = os.environ.get('SUPABASE_KEY')
    if not url or not key:
      raise RuntimeError('SUPABASE_URL and SUPABASE_KEY must be set in environment')
    _supabase = create_client(url, key)
  return _supabase


def get_supabase_admin() -> Client:
  global _supabase_admin
  if _supabase_admin is None:
    url = os.environ.get('SUPABASE_URL')
    key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY') or os.environ.get('SUPABASE_KEY')
    if not url or not key:
      raise RuntimeError('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
    _supabase_admin = create_client(url, key)
  return _supabase_admin
