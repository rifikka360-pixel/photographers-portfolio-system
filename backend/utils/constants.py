SRI_LANKAN_DISTRICTS = [
  'Colombo',
  'Kandy',
  'Galle',
  'Jaffna',
  'Matara',
  'Kurunegala',
  'Anuradhapura',
  'Ratnapura',
  'Badulla',
  'Batticaloa',
  'Trincomalee',
  'Ampara',
  'Kalutara',
  'Gampaha',
  'Mannar',
  'Vavuniya',
  'Mullaitivu',
  'Kilinochchi',
  'Polonnaruwa',
  'Monaragala',
  'Hambantota',
  'Puttalam',
  'Kegalle',
  'Nuwara Eliya',
  'Matale'
]

VALID_ROLES = ['customer', 'photographer']
VALID_SORTS = ['cheapest', 'high_ranking', 'most_preferred', 'most_experienced', 'newest']
VALID_BOOKING_STATUSES = ['Pending', 'Confirmed', 'Declined']
ALLOWED_IMAGE_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp'}

PHOTOGRAPHIC_FEATURES = [
  {'key': 'drone_videography', 'label': 'Drone Videography', 'icon': '🚁', 'category': 'equipment'},
  {'key': 'gimbal_videography', 'label': 'Gimbal Videography', 'icon': '🎬', 'category': 'equipment'},
  {'key': 'cinematic_video', 'label': 'Cinematic Video', 'icon': '🎥', 'category': 'equipment'},
  {'key': 'aerial_photography', 'label': 'Aerial Photography', 'icon': '🛸', 'category': 'equipment'},
  {'key': '360_photography', 'label': '360° Photography', 'icon': '🌐', 'category': 'equipment'},
  {'key': 'underwater', 'label': 'Underwater', 'icon': '🤿', 'category': 'equipment'},
  {'key': 'studio_lighting', 'label': 'Studio Lighting', 'icon': '💡', 'category': 'studio'},
  {'key': 'green_screen', 'label': 'Green Screen', 'icon': '🟩', 'category': 'studio'},
  {'key': 'product_setup', 'label': 'Product Setup', 'icon': '📦', 'category': 'studio'},
  {'key': 'outdoor_studio', 'label': 'Outdoor Studio', 'icon': '🌿', 'category': 'studio'},
  {'key': 'same_day_edit', 'label': 'Same-Day Edit', 'icon': '⚡', 'category': 'service'},
  {'key': 'live_streaming', 'label': 'Live Streaming', 'icon': '📡', 'category': 'service'},
  {'key': 'photo_album', 'label': 'Photo Album Design', 'icon': '📖', 'category': 'service'},
  {'key': 'video_highlight', 'label': 'Video Highlight Reel', 'icon': '✨', 'category': 'service'},
]

VALID_FEATURE_KEYS = {f['key'] for f in PHOTOGRAPHIC_FEATURES}

SPECIALTIES = [
  {'key': 'wedding', 'label': 'Wedding', 'icon': '💒'},
  {'key': 'portrait', 'label': 'Portrait', 'icon': '👤'},
  {'key': 'corporate', 'label': 'Corporate', 'icon': '🏢'},
  {'key': 'event', 'label': 'Events', 'icon': '🎉'},
  {'key': 'newborn', 'label': 'Newborn & Family', 'icon': '👶'},
  {'key': 'fashion', 'label': 'Fashion', 'icon': '👗'},
  {'key': 'real_estate', 'label': 'Real Estate', 'icon': '🏠'},
  {'key': 'sports', 'label': 'Sports', 'icon': '⚽'},
  {'key': 'food', 'label': 'Food & Product', 'icon': '🍽️'},
  {'key': 'travel', 'label': 'Travel & Landscape', 'icon': '🏔️'},
]

VALID_SPECIALTIES = {s['key'] for s in SPECIALTIES}

STUDIO_TYPES = [
  {'key': 'professional_studio', 'label': 'Professional Studio', 'icon': '🏛️'},
  {'key': 'home_studio', 'label': 'Home Studio', 'icon': '🏡'},
  {'key': 'mobile_setup', 'label': 'Mobile Setup', 'icon': '🚐'},
  {'key': 'outdoor_only', 'label': 'Outdoor Only', 'icon': '🌅'},
]

VALID_STUDIO_TYPES = {s['key'] for s in STUDIO_TYPES}
