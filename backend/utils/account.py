from datetime import datetime, timedelta, timezone

from flask import jsonify

REACTIVATION_WINDOW_DAYS = 30


def is_profile_active(profile):
  if not profile:
    return False
  return profile.get('is_active', True) is not False


def is_deactivated(profile):
  return profile.get('is_active') is False


def _parse_deactivated_at(value):
  if not value:
    return None
  if isinstance(value, datetime):
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
  try:
    text = str(value).replace('Z', '+00:00')
    parsed = datetime.fromisoformat(text)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
  except (TypeError, ValueError):
    return None


def reactivation_deadline(profile):
  deactivated_at = _parse_deactivated_at(profile.get('deactivated_at'))
  if not deactivated_at:
    return None
  return deactivated_at + timedelta(days=REACTIVATION_WINDOW_DAYS)


def can_reactivate(profile):
  if not is_deactivated(profile):
    return False
  deadline = reactivation_deadline(profile)
  if not deadline:
    return False
  return datetime.now(timezone.utc) <= deadline


def days_remaining_to_reactivate(profile):
  deadline = reactivation_deadline(profile)
  if not deadline:
    return 0
  remaining = deadline - datetime.now(timezone.utc)
  return max(0, remaining.days)


def reactivation_payload(profile):
  info = {
    'can_reactivate': can_reactivate(profile),
    'days_remaining': days_remaining_to_reactivate(profile),
    'deactivated_at': profile.get('deactivated_at')
  }
  deadline = reactivation_deadline(profile)
  if deadline:
    info['reactivation_deadline'] = deadline.isoformat()
  return info


def safe_profile(profile):
  return {k: v for k, v in profile.items() if k != 'password_hash'}
