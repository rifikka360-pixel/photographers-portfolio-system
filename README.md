# Pixora — Photographer Marketplace for Sri Lanka

Pixora is a dual-sided marketplace connecting freelance photographers with clients across Sri Lanka. Browse portfolios, compare LKR pricing, and book photography sessions with offline payment settlement.

## Documentation (school-friendly)

| Guide | Audience | File |
|-------|----------|------|
| **User guide** | Customers, photographers, visitors | [docs/USER-GUIDE.md](docs/USER-GUIDE.md) |
| **Technical guide** | Students explaining how the system works | [docs/TECHNICAL-GUIDE.md](docs/TECHNICAL-GUIDE.md) |
| **Print / PDF (both guides)** | Submission or printing | [docs/Pixora-Student-Documentation.html](docs/Pixora-Student-Documentation.html) — open in browser → Print → Save as PDF |

For full product specs see `Pixora-PRD.md` and `Pixora-Documentation.md`.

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
   - `migrations/add_account_deactivation.sql` for account deactivate/reactivate (adds `is_active`, `deactivated_at`)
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

### Local vs hosted (important)

| Piece | Local (`127.0.0.1:5000`) | Hosted (Workers.dev / Vercel) |
|--------|---------------------------|-------------------------------|
| Frontend | Served by Flask | Cloudflare Workers / static host |
| API | Same machine (`config.js` uses local origin) | Railway (`config.js` sets `PIXORA_API_URL`) |
| Database | Your Supabase project | **Same** Supabase project (same `.env` keys on Railway) |

Data is shared. If deactivate works locally but a profile still appears on the hosted site, **Railway is running old backend code** without the `is_active` filter. Push latest code and **redeploy Railway**.

Verify after deploy:

```bash
curl https://YOUR-RAILWAY-URL/api/version
curl https://YOUR-RAILWAY-URL/api/photographers/search
```

Search should not include photographers with `is_active: false` in Supabase.

### Backend (Railway / Render)

1. Push **latest** code to GitHub
2. Service root: `backend/` (uses `railway.toml` + gunicorn)
3. Set the **same** `SUPABASE_*` variables as local `backend/.env`
4. Redeploy after every backend change
5. Check `GET /api/version` includes `account_deactivate`

### Frontend (Cloudflare Workers / Vercel)

Deploy the `frontend/` folder. `config.js` auto-uses Railway on non-localhost hosts.

Redeploy Workers after frontend changes:

```bash
cd frontend && npx wrangler deploy
```

### Supabase

One project for local and production. Run `migrations/add_account_deactivation.sql` once so `is_active` / `deactivated_at` exist.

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
