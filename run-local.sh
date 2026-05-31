#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/backend"

if [ ! -d "venv" ]; then
  echo "Creating virtual environment..."
  python3 -m venv venv
fi

source venv/bin/activate
pip install -r requirements.txt -q

if [ ! -f ".env" ]; then
  echo ""
  echo "⚠️  No .env file found. Copy backend/.env.example to backend/.env and add your Supabase credentials."
  echo ""
  cp .env.example .env
  echo "Created backend/.env from template — please edit it before running."
  exit 1
fi

echo ""
echo "🚀 Starting Pixora at http://localhost:5000"
echo "   Press Ctrl+C to stop"
echo ""

python app.py
