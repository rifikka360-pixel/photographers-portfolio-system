# Pixora — Technical Guide (Easy Version)

**Who is this for?** School students, beginners, or anyone explaining *how Pixora works under the hood* — for a report, viva, or demo.

**What you will learn:**

1. The big picture (3 layers)
2. Main folders and files
3. Database tables (in plain English)
4. How login works (JWT)
5. Main API endpoints
6. How to run the project on your computer

---

## 1. Big picture — three layers

Think of Pixora like a **restaurant**:

| Layer | Real name | Job | Technology |
|-------|-----------|-----|------------|
| **Front of house** | Frontend | What users see and click | HTML, CSS (Tailwind), JavaScript |
| **Kitchen** | Backend (API) | Rules, checks, talks to database | Python **Flask** |
| **Pantry** | Database + file storage | Saves users, bookings, photos | **Supabase** (PostgreSQL + Storage) |

```mermaid
flowchart LR
  Browser[Browser\nHTML + JS]
  Flask[Flask API\nPython]
  Supabase[(Supabase\nPostgreSQL + Storage)]

  Browser -->|HTTP JSON| Flask
  Flask -->|supabase-py| Supabase
```

**Important:** The browser never talks to the database directly. It only talks to Flask. Flask uses a secret **service role key** to read/write Supabase safely.

---

## 2. What happens when a customer books?

Step by step (good for a sequence diagram in your report):

1. Customer is on `photographer-profile.html` and picks a package + date.
2. JavaScript in `frontend/js/booking.js` calls `apiRequest()` from `api.js`.
3. Request goes to `POST /api/bookings` with a **JWT token** in the header (`Authorization: Bearer ...`).
4. Flask `bookings.py` checks:
   - Is the token valid?
   - Is the user a **customer**?
   - Is the date in the future?
   - Does the package belong to that photographer?
5. Flask inserts a row into the `bookings` table with status **Pending**.
6. Photographer opens dashboard → `GET /api/photographer/bookings`.
7. Photographer clicks Accept → `PUT /api/bookings/{id}/accept` → status becomes **Confirmed**.

---

## 3. Project folder structure

```
photographers-portfolio-system/
├── frontend/                 # Website pages and scripts
│   ├── index.html            # Home / search
│   ├── login.html, register.html
│   ├── customer-dashboard.html
│   ├── photographer-dashboard.html
│   ├── photographer-profile.html
│   ├── css/styles.css
│   └── js/
│       ├── config.js         # API base URL (local vs Railway)
│       ├── api.js            # fetch() wrapper + token storage
│       ├── auth.js           # Login, register, reactivate
│       ├── search.js         # Home page photographer list
│       ├── booking.js        # Booking form on profile page
│       └── dashboard.js      # Both dashboards
├── backend/                  # Flask API
│   ├── app.py                # Starts app, registers routes, serves frontend locally
│   ├── routes/
│   │   ├── auth.py           # Register, login, deactivate, reactivate
│   │   ├── photographers.py  # Search, profiles, portfolio, packages
│   │   └── bookings.py       # Create and manage bookings
│   ├── middleware/auth.py    # JWT check, role check
│   └── utils/                # Helpers (JWT, Supabase client, validation)
├── supabase_schema.sql       # Create tables in Supabase
├── migrations/               # Extra SQL (e.g. account deactivation)
└── docs/                     # This guide + USER-GUIDE.md
```

---

## 4. Frontend — how pages talk to the API

### 4.1 `config.js`

- On **localhost**, API URL is usually the same as the page (Flask serves everything on port 5000).
- On **hosted** frontend (e.g. Cloudflare Workers), `PIXORA_API_URL` points to Railway.

### 4.2 `api.js`

- Saves the JWT in **localStorage** after login.
- Adds header: `Authorization: Bearer <token>` on protected calls.
- If the server returns 401, it clears the token and sends the user to login.

### 4.3 No React / No Next.js

Pixora uses **vanilla JavaScript** — each HTML page loads the scripts it needs. Good for school projects because there is less framework magic to learn.

---

## 5. Backend — Flask blueprints

Flask groups routes into **blueprints** (like modules):

| Blueprint | URL prefix | Purpose |
|-----------|------------|---------|
| `auth_bp` | `/api/auth` | Register, login, me, deactivate, reactivate |
| `photographers_public_bp` | `/api/photographers` | Search and public profiles (no login) |
| `photographer_protected_bp` | `/api/photographer` | Portfolio, packages, profile edit (photographer only) |
| `bookings_bp` | `/api` | Bookings for customers and photographers |

**Entry file:** `backend/app.py` creates the app, enables **CORS** (so hosted frontend can call Railway), and registers all blueprints.

**Health checks:**

- `GET /api/health` → `{ "status": "ok" }`
- `GET /api/version` → lists features (e.g. `account_deactivate`)

---

## 6. Authentication — JWT in simple words

**JWT** = JSON Web Token. It is a long string the server gives you after a correct login.

1. User sends email + password to `POST /api/auth/login`.
2. Server checks password against `password_hash` in the `profiles` table (hashed with Werkzeug — not stored as plain text).
3. Server builds a JWT containing `user_id`, `email`, and `role`.
4. Frontend stores the token and sends it on every protected request.
5. `middleware/auth.py` decodes the token with `SECRET_KEY`. If invalid or expired → 401 Unauthorized.

**Roles:** Middleware can require `customer` or `photographer` so a customer cannot accept bookings on behalf of a photographer.

---

## 7. Account deactivation (technical)

Extra columns on `profiles`:

| Column | Type | Meaning |
|--------|------|---------|
| `is_active` | boolean | `false` = deactivated |
| `deactivated_at` | timestamp | When they deactivated |

**Rules (in `backend/utils/account.py`):**

- Deactivated users cannot log in normally.
- Within **30 days**, login offers **reactivation** (`POST /api/auth/reactivate`).
- Search only returns photographers where `is_active` is not false.

SQL migration: `migrations/add_account_deactivation.sql`

---

## 8. Database design (Supabase / PostgreSQL)

### 8.1 Tables

| Table | Stores… | Linked to… |
|-------|---------|------------|
| `profiles` | Name, email, role, district, bio, rating, active flag | `auth.users` (UUID) |
| `packages` | Service name, description, price_lkr | `profiles.id` (photographer) |
| `bookings` | Customer, photographer, package, event_date, status | profiles + packages |
| `portfolio_images` | URL of each gallery image | photographer |

### 8.2 Booking status values

Only three allowed values (enforced in SQL and Python):

- `Pending`
- `Confirmed`
- `Declined`

### 8.3 Storage bucket

- Bucket name: **`portfolio-images`**
- Public read — customers can see photos on the profile page
- Upload goes through Flask → Supabase Storage → URL saved in `portfolio_images`

### 8.4 Row Level Security (RLS)

Supabase can block direct client access to tables. Pixora’s main app uses the **service role** from Flask, but RLS policies in `supabase_schema.sql` still document who *should* read/write what (good for security explanations in reports).

---

## 9. API reference (main endpoints)

### Auth — `/api/auth`

| Method | Path | Auth? | Description |
|--------|------|-------|-------------|
| POST | `/register` | No | Create account |
| POST | `/login` | No | Returns JWT (or reactivation prompt) |
| POST | `/reactivate` | No | Restore deactivated account |
| POST | `/deactivate` | Yes | Deactivate own account |
| GET | `/me` | Yes | Current user profile |
| GET | `/districts` | No | List of Sri Lankan districts |

### Photographers — public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/photographers/search` | List with filters (district, sort) |
| GET | `/api/photographers/{id}` | Profile details |
| GET | `/api/photographers/{id}/packages` | Their packages |
| GET | `/api/photographers/{id}/portfolio` | Their gallery |

### Photographer — protected (JWT + role photographer)

| Method | Path | Description |
|--------|------|-------------|
| PUT | `/api/photographer/profile` | Update bio, name, district |
| POST | `/api/photographer/portfolio/upload` | Upload images |
| DELETE | `/api/photographer/portfolio/{id}` | Remove image |
| POST/PUT/DELETE | `/api/photographer/packages` | Manage packages |

### Bookings

| Method | Path | Who |
|--------|------|-----|
| POST | `/api/bookings` | Customer — create booking |
| GET | `/api/customer/bookings` | Customer — list own |
| GET | `/api/photographer/bookings` | Photographer — list incoming |
| PUT | `/api/bookings/{id}/accept` | Photographer |
| PUT | `/api/bookings/{id}/decline` | Photographer |
| PUT | `/api/customer/profile` | Customer — update profile |

---

## 10. Validation (what the server checks)

Examples from `backend/utils/validators.py` and route logic:

| Field | Rule |
|-------|------|
| Email | Valid format |
| Password | Minimum 8 characters |
| Role | Must be `customer` or `photographer` |
| District | Must be in the official Sri Lanka list |
| Package price | Greater than 0 |
| Event date | Not in the past |
| Images | Allowed extensions: jpg, jpeg, png, webp |

This is **server-side validation** — even if someone bypasses the HTML form, Flask still rejects bad data.

---

## 11. Environment variables (backend `.env`)

| Variable | Purpose |
|----------|---------|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_KEY` | Anon key (less used when admin client is used) |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret — backend only, full DB access |
| `SECRET_KEY` | Signs JWT tokens — keep random and private |
| `FLASK_DEBUG` | `true` for local development |
| `PORT` | Usually `5000` |
| `FRONTEND_URL` | Allowed CORS origin when deployed |

**Never** put the service role key in `frontend/js` — anyone could steal it from the browser.

---

## 12. Running locally (for demos)

```bash
# 1. Create Supabase project and run supabase_schema.sql (+ migrations if needed)
# 2. Copy env file
cp backend/.env.example backend/.env
# Edit backend/.env with your Supabase keys

# 3. Start everything
chmod +x run-local.sh
./run-local.sh
```

Open: **http://localhost:5000**

Flask serves both API and static HTML on one port — easy for school laptops without separate frontend servers.

---

## 13. Deployment (simple overview)

| Part | Typical host | Notes |
|------|--------------|-------|
| Frontend | Cloudflare Workers / Vercel | Static files + `config.js` |
| Backend | Railway / Render | `gunicorn` via `Procfile` |
| Database | Supabase cloud | Same project for local and production |

**Common student mistake:** Frontend on Workers points to Railway, but Railway still runs **old code** without `is_active` filter — deactivated photographers still appear. Fix: push latest code and redeploy backend; check `GET /api/version`.

---

## 14. Security checklist (for reports)

| Topic | What Pixora does |
|-------|------------------|
| Passwords | Hashed before storage |
| API access | JWT on protected routes |
| Roles | Customer vs photographer enforced in middleware |
| Database key | Service role only on server |
| Payments | Not online — reduces PCI complexity |
| Deactivation | Hides inactive photographers from search |

---

## 15. What is *not* in this version (out of scope)

Useful to mention so examiners know you understand limits:

- No online payment gateway (Stripe, PayHere, etc.)
- No in-app chat between customer and photographer
- No email notifications for new bookings (unless added later)
- No mobile app — web browser only
- Ratings may be stored but full review system may be limited

See `Pixora-PRD.md` for the original product specification.

---

## 16. Glossary (short)

| Term | Meaning |
|------|---------|
| **API** | Application Programming Interface — URLs that return JSON data |
| **JWT** | Login token passed with each request |
| **Flask** | Python library for building web APIs |
| **Supabase** | Cloud service: PostgreSQL database + file storage + auth helpers |
| **CORS** | Rules that let a frontend on one domain call an API on another |
| **LKR** | Sri Lankan Rupee — all package prices |
| **RLS** | Row Level Security — database rules per user |

---

## 17. Related documents

| Document | Content |
|----------|---------|
| [Pixora-Student-Documentation.html](./Pixora-Student-Documentation.html) | User + technical guide in one printable HTML page |
| [USER-GUIDE.md](./USER-GUIDE.md) | How to use the website (non-technical) |
| [README.md](../README.md) | Setup and deployment commands |
| [Pixora-PRD.md](../Pixora-PRD.md) | Full product requirements |
| [Pixora-Documentation.md](../Pixora-Documentation.md) | Detailed system documentation (advanced) |

---

*Pixora v1.1 — School project documentation. Written for clarity, not for professional API consumers.*
