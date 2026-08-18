import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from routes.auth import auth_bp
from routes.bookings import bookings_bp
from routes.photographers import photographers_public_bp, photographer_protected_bp

load_dotenv()

FRONTEND_DIR = Path(__file__).resolve().parent.parent / 'frontend'


def create_app():
  app = Flask(__name__, static_folder=str(FRONTEND_DIR), static_url_path='')
  app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key-change-in-production')
  app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

  default_origins = [
    'http://localhost:5000',
    'http://localhost:3000',
    'http://127.0.0.1:5000'
  ]
  frontend_url = os.environ.get('FRONTEND_URL', '').strip()
  if frontend_url:
    default_origins.append(frontend_url)

  cors_env = os.environ.get('CORS_ORIGINS', '').strip()
  if cors_env:
    cors_origins = [o.strip() for o in cors_env.split(',') if o.strip()]
  else:
    cors_origins = list(dict.fromkeys(default_origins))

  CORS(
    app,
    origins=cors_origins,
    supports_credentials=True,
    allow_headers=['Content-Type', 'Authorization'],
    methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
  )

  app.register_blueprint(auth_bp, url_prefix='/api/auth')
  app.register_blueprint(photographers_public_bp, url_prefix='/api/photographers')
  app.register_blueprint(photographer_protected_bp, url_prefix='/api/photographer')
  app.register_blueprint(bookings_bp, url_prefix='/api')

  @app.route('/api/health')
  def health():
    return {'status': 'ok', 'service': 'Pixora API'}

  @app.route('/api/version')
  def version():
    return {
      'service': 'Pixora API',
      'version': '1.1.0',
      'features': [
        'account_deactivate',
        'account_reactivate',
        'booking_accept_decline',
        'customer_profile',
        'advanced_search_filters',
        'feature_tags',
        'availability_calendar'
      ]
    }

  @app.route('/')
  def index():
    return send_from_directory(FRONTEND_DIR, 'index.html')

  @app.route('/<path:path>')
  def serve_frontend(path):
    if path.startswith('api/') or path == 'api':
      return jsonify({'error': 'API endpoint not found'}), 404

    file_path = FRONTEND_DIR / path
    if file_path.exists() and file_path.is_file():
      return send_from_directory(FRONTEND_DIR, path)
    if path.endswith('.html'):
      return send_from_directory(FRONTEND_DIR, path)
    return send_from_directory(FRONTEND_DIR, 'index.html')

  return app


app = create_app()

if __name__ == '__main__':
  port = int(os.environ.get('PORT', 5000))
  debug = os.environ.get('FLASK_DEBUG', 'true').lower() == 'true'
  app.run(host='0.0.0.0', port=port, debug=debug)
