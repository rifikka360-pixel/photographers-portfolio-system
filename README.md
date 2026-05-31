# Pixora — Photographer Marketplace for Sri Lanka

Pixora is a dual-sided marketplace connecting freelance photographers with clients across Sri Lanka. Browse portfolios, compare LKR pricing, and book photography sessions with offline payment settlement.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, Tailwind CSS, Vanilla JavaScript |
| Backend | Python Flask |
| Database | Supabase (PostgreSQL + Storage) |
| Auth | Supabase Auth + JWT tokens |

## Project Structure

```
photographers-portfolio-system/
├── backend/           # Flask API server
├── frontend/          # Static HTML/JS pages
├── supabase_schema.sql
├── run-local.sh       # One-command local startup
└── Pixora.jpeg        # Brand logo
```

## Local Setup (Step by Step)

### 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a free account/project
2. Open **SQL Editor** and run:
   - `supabase_schema.sql` (full setup), **or**
   - `supabase_migration_auth.sql` if tables already exist (adds login columns)
3. Go to **Authentication → Providers → Email** → turn **Email** **ON** (optional — login now works via Flask JWT even if this stays off)
6. Copy your credentials from **Project Settings → API**:
   - Project URL → `SUPABASE_URL`
   - `anon` public key → `SUPABASE_KEY`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY`

### 2. Configure Environment

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your Supabase credentials:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SECRET_KEY=any-random-string
FLASK_DEBUG=true
PORT=5000
FRONTEND_URL=http://localhost:5000
```

### 3. Run Locally

```bash
chmod +x run-local.sh
./run-local.sh
```

Open **http://localhost:5000** in your browser.

The Flask server serves both the API and frontend on a single port for easy local testing.

### Manual Run (Alternative)

```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env       # then edit .env
python app.py
```

## Testing the Full Flow Locally

1. **Register a Photographer** at `/register.html` — select role "Photographer", pick a district
2. **Login** → redirected to Photographer Dashboard
3. **Add packages** (e.g. "Wedding Basic" — Rs. 50,000) in the Packages tab
4. **Upload portfolio images** in the Portfolio tab
5. **Edit bio** in the Profile tab
6. **Logout**, then **Register a Customer** account
7. **Browse** photographers on the home page — test district filter and sort options
8. **Click a photographer** → view profile → **Book Service**
9. **Login as photographer** → accept/decline the booking in the Bookings tab
10. **Login as customer** → see updated booking status in My Bookings

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login, returns JWT |
| GET | `/api/auth/me` | Current user profile |
| GET | `/api/photographers/search` | Search with filters |
| GET | `/api/photographers/{id}` | Public profile |
| POST | `/api/bookings` | Create booking (customer) |
| GET | `/api/customer/bookings` | Customer booking history |
| GET | `/api/photographer/bookings` | Photographer bookings |
| PUT | `/api/bookings/{id}/accept` | Accept booking |
| PUT | `/api/bookings/{id}/decline` | Decline booking |

See `Pixora-PRD.md` for the complete API reference.

## Deployment

### Backend (Railway / Render)

1. Push to GitHub
2. Create a new service pointing to the `backend/` directory
3. Set environment variables from `.env.example`
4. Start command: `python app.py`

### Frontend (Vercel)

For production, deploy the `frontend/` folder to Vercel and update the API base URL in `frontend/js/api.js`:

```javascript
const API_BASE = 'https://your-backend.railway.app'
```

Or set `window.PIXORA_API_URL` before loading `api.js`.

### Supabase

Use the same Supabase project for both local and production. Update `FRONTEND_URL` in backend env to your Vercel URL for CORS.

## Security Notes

- Passwords are hashed by Supabase Auth (bcrypt)
- JWT tokens required for all protected routes
- Role-based access control (customer vs photographer)
- Server-side validation for dates, prices, and package ownership
- Service role key is backend-only — never expose in frontend

## Currency

All prices are in **Sri Lankan Rupees (LKR / Rs.)**. Payments are handled offline (cash or bank transfer) after booking confirmation.

## License

School project — Pixora v1.0
