import re
from datetime import date

from utils.constants import SRI_LANKAN_DISTRICTS, VALID_ROLES


def is_valid_email(email):
  if not email or not isinstance(email, str):
    return False
  pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
  return re.match(pattern, email.strip()) is not None


def is_valid_password(password):
  return isinstance(password, str) and len(password) >= 8


def is_valid_district(district):
  return district in SRI_LANKAN_DISTRICTS


def is_valid_role(role):
  return role in VALID_ROLES


def is_valid_full_name(name):
  return isinstance(name, str) and len(name.strip()) >= 2


def is_future_or_today(event_date):
  if isinstance(event_date, str):
    try:
      event_date = date.fromisoformat(event_date)
    except ValueError:
      return False
  return event_date >= date.today()


def is_positive_price(price):
  try:
    return float(price) > 0
  except (TypeError, ValueError):
    return False
