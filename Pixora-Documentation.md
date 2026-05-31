# Pixora — System Documentation

**Version:** 1.0  
**Project Type:** Web Application (School Project)  
**Market:** Sri Lanka — Local Photographers & Clients  
**Currency:** Sri Lankan Rupee (LKR / Rs.)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Overview](#2-system-overview)
3. [User Roles & Actors](#3-user-roles--actors)
4. [Feature Specifications](#4-feature-specifications)
5. [Architecture & Design](#5-architecture--design)
6. [Technology Stack](#6-technology-stack)
7. [Project Structure](#7-project-structure)
8. [Database Design](#8-database-design)
9. [Authentication & Security](#9-authentication--security)
10. [API Reference](#10-api-reference)
11. [Frontend Architecture](#11-frontend-architecture)
12. [UI / UX Design](#12-ui--ux-design)
13. [Validation Rules](#13-validation-rules)
14. [Environment Configuration](#14-environment-configuration)
15. [Local Development](#15-local-development)
16. [Deployment Guide](#16-deployment-guide)
17. [Out of Scope & Future Enhancements](#17-out-of-scope--future-enhancements)

---

## 1. Executive Summary

**Pixora** is a dual-sided web marketplace that connects freelance photographers with clients who need photography services for events across Sri Lanka. Photographers can build a public storefront (profile, portfolio, pricing packages), while customers can search, compare, and request bookings for specific dates.

Key characteristics:

- All pricing is displayed and stored in **Sri Lankan Rupees (LKR)**
- Payments are handled **offline** (cash or bank transfer) — no payment gateway
- Booking lifecycle is tracked digitally: **Pending → Confirmed / Declined**
- Built with a **Flask REST API**, **Vanilla JavaScript frontend**, and **Supabase** (PostgreSQL + Storage)

---

## 2. System Overview

Pixora operates as a three-tier web application:

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT (Browser)                        │
│   HTML5 + Tailwind CSS + Vanilla JavaScript                 │
│   Pages: Home, Login, Register, Profiles, Dashboards        │
└──────────────────────────┬──────────────────────────────────┘
                           │  fetch() / REST (JSON)
                           │  Authorization: Bearer <JWT>
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                  APPLICATION SERVER (Flask)                 │
│   Routes: Auth, Photographers, Bookings, Portfolio          │
│   Middleware: JWT verification, Role-based access           │
└──────────────────────────┬──────────────────────────────────┘
                           │  supabase-py client
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                    SUPABASE (Cloud)                         │
│   PostgreSQL: profiles, packages, bookings, portfolio     │
│   Auth: auth.users (user identity / UUID)                   │
│   Storage: portfolio-images bucket (public URLs)            │
└─────────────────────────────────────────────────────────────┘
```

### High-Level Data Flow

1. **Visitor** browses photographers on the home page (no login required)
2. **Customer** registers, logs in, selects a package, and submits a booking request
3. **Photographer** receives the booking on their dashboard and accepts or declines it
4. **Customer** sees the updated status on their booking history page
5. **Payment** is settled offline after confirmation — Pixora only tracks status

---

## 3. User Roles & Actors

| Role | Authentication | Capabilities |
|---|---|---|
| **Anonymous Visitor** | None | Browse home page, search/filter photographers, view public profiles |
| **Registered Customer** | JWT token | Submit booking requests, view booking history and status |
| **Registered Photographer** | JWT token | Manage profile, upload portfolio, create packages, accept/decline bookings |

Role is chosen at registration and stored in the `profiles.role` column (`customer` or `photographer`). Each role has a dedicated dashboard and restricted API access enforced by backend middleware.

---

## 4. Feature Specifications

### UC-01 — User Registration & Authentication

**Registration fields:**

| Field | Type | Validation |
|---|---|---|
| Full Name | Text | Required, min 2 characters |
| Email | Email | Required, unique, valid format |
| Password | Password | Required, min 8 characters |
| District | Dropdown | Must be a valid Sri Lankan district |
| Role | Radio | `customer` or `photographer` |

**Flow:**

1. User submits the registration form
2. Backend validates all fields server-side
3. Supabase Admin API creates the user in `auth.users`
4. A bcrypt `password_hash` and profile row are inserted into `profiles`
5. User is redirected to the login page

**Login flow:**

1. User submits email + password
2. Backend looks up profile by email and verifies password with bcrypt
3. A JWT access token (7-day expiry) is issued
4. Token and user object are stored in `localStorage`
5. User is redirected to the appropriate dashboard based on role

---

### UC-02 — Photographer Profile & Portfolio Management

Photographers manage their public storefront from a tabbed dashboard.

#### Profile Management
- Edit full name, bio, and district
- Upload or remove a **profile photo** (stored in Supabase Storage)
- Profile photo URL saved in `profiles.profile_image_url`

#### Portfolio Image Upload
- Upload one or multiple images (jpg, jpeg, png, webp)
- Files uploaded to Supabase `portfolio-images` bucket under `{user_id}/{uuid}.{ext}`
- Public URL stored in `portfolio_images` table
- Images displayed in a grid on the public profile page
- Photographers can delete individual portfolio images

#### Service Package Management
- Create packages with: **Package Name**, **Description**, **Price (LKR)**
- Edit and delete existing packages
- Price must be a positive number
- Packages appear on the photographer's public profile and in the booking form

---

### UC-03 — Multi-Criteria Search & Filter

Available on the home page to all visitors and customers.

| Filter | Logic |
|---|---|
| **Nearby Location (District)** | Filters `profiles` where `district = selected_value` |
| **Cheapest** | Sorts by lowest `MIN(price_lkr)` from packages (ascending) |
| **High Ranking** | Sorts by `average_rating` descending |
| **Most Preferred** | Sorts by count of bookings with `status = 'Confirmed'` descending |

**Search result card displays:**
- Full name, district, bio snippet
- Star rating (1–5)
- Starting price (lowest package price in LKR)
- Confirmed booking count
- Thumbnail (first portfolio image or default logo)

**Pagination:**
- Results paginated at **9 photographers per page**
- Infinite scroll loads additional pages automatically via `IntersectionObserver`
- API returns `total`, `page`, `limit`, and `has_more` fields

---

### UC-04 — Session Booking Dispatch (Customer)

**Flow:**

1. Customer navigates to a photographer's public profile
2. Clicks **"Book Service"** (login required — redirects if not authenticated)
3. Modal form appears with:
   - Package selector (dropdown showing name + LKR price)
   - Event date picker (must be today or a future date)
4. Customer submits → new row in `bookings` with `status = 'Pending'`
5. Photographer sees the request on their dashboard

**Server-side validations:**
- Customer must be authenticated with `customer` role
- `event_date` must be today or in the future
- `package_id` must belong to the target photographer
- Duplicate booking prevention: same customer + photographer + date (excluding Declined)

---

### UC-05 — Booking Cycle Management (Photographer)

**Flow:**

1. Photographer views bookings grouped by status: **Pending**, **Confirmed**, **Declined**
2. For each **Pending** booking, displays:
   - Customer name
   - Package name and LKR price
   - Event date
   - **Accept** and **Decline** buttons
3. Accept → `status = 'Confirmed'`
4. Decline → `status = 'Declined'`
5. Customer dashboard reflects the updated status automatically

**Customer booking history shows:**
- Photographer name and district
- Package, date, price
- Status badge (color-coded)
- Offline payment reminder when status is Confirmed

---

## 5. Architecture & Design

### Architectural Pattern

Pixora follows a **client-server REST API architecture** with a **thin frontend** and **stateless backend**:

| Layer | Responsibility |
|---|---|
| **Presentation** | HTML pages, Tailwind styling, client-side JS for UI logic and API calls |
| **Application** | Flask blueprints, request validation, business logic, JWT auth |
| **Data** | Supabase PostgreSQL for relational data, Supabase Storage for images |

### Backend Module Design

```
backend/
├── app.py                    # Flask app factory, blueprint registration, static serving
├── routes/
│   ├── auth.py               # Register, login, logout, me, districts
│   ├── photographers.py      # Public search/profile + protected photographer CRUD
│   └── bookings.py           # Booking create, list, accept, decline
├── middleware/
│   └── auth.py               # JWT decode, require_auth, require_role decorators
└── utils/
    ├── constants.py          # Districts, roles, sort options, allowed file types
    ├── validators.py         # Email, password, date, price validation helpers
    ├── jwt_utils.py          # JWT create/decode (PyJWT, HS256)
    └── supabase_client.py    # Singleton Supabase clients (anon + service role)
```

### Blueprint Routing Map

| Blueprint | URL Prefix | Access |
|---|---|---|
| `auth_bp` | `/api/auth` | Public + authenticated |
| `photographers_public_bp` | `/api/photographers` | Public |
| `photographer_protected_bp` | `/api/photographer` | Photographer only |
| `bookings_bp` | `/api` | Customer + Photographer (role-specific routes) |

### Request Lifecycle (Protected Route)

```
Client Request
    │
    ▼
Flask Route Handler
    │
    ▼
@require_role('photographer') decorator
    │
    ├── Extract Bearer token from Authorization header
    ├── Decode JWT with SECRET_KEY (PyJWT)
    ├── Load profile from Supabase by user ID
    ├── Verify role matches required role
    │
    ▼
Route Business Logic
    │
    ▼
Supabase Query (service role for writes)
    │
    ▼
JSON Response
```

### Authentication Design Decision

Pixora uses a **hybrid auth model**:

| Component | Purpose |
|---|---|
| **Supabase `auth.users`** | Provides canonical UUID for each user (FK target for all tables) |
| **Supabase Admin API** | Creates users at registration (`auth.admin.create_user`) |
| **Werkzeug bcrypt** | Stores `password_hash` in `profiles` for login verification |
| **Flask JWT (PyJWT)** | Issues session tokens independent of Supabase Email provider settings |

This design ensures login works even when Supabase's Email provider is disabled, while still leveraging Supabase for user identity and database integration.

---

## 6. Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Frontend markup | HTML5 | — | Page structure |
| Frontend styling | Tailwind CSS (CDN) | 3.x | Utility-first responsive layout |
| Frontend styling | Custom CSS (`styles.css`) | — | Pixora brand, components, sticky footer |
| Frontend logic | Vanilla JavaScript | ES6+ | API calls, DOM manipulation, auth state |
| Backend framework | Python Flask | 3.0.3 | REST API server |
| CORS | Flask-CORS | 4.0.1 | Cross-origin support for deployment |
| Database | Supabase (PostgreSQL) | — | Relational data storage |
| File storage | Supabase Storage | — | Portfolio and profile images |
| Auth hashing | Werkzeug Security | 3.0.4 | bcrypt password hashing |
| Session tokens | PyJWT | 2.9.0 | HS256 JWT access tokens |
| Supabase client | supabase-py | 2.7.4 | Database and storage operations |
| HTTP client | httpx | 0.27.2 | Supabase SDK dependency |
| Config | python-dotenv | 1.0.1 | Environment variable loading |

### Planned Hosting (Production)

| Component | Platform | Tier |
|---|---|---|
| Frontend | Vercel | Free |
| Backend | Railway or Render | Free |
| Database + Storage | Supabase | Free |
| Version control | GitHub | Free |

---

## 7. Project Structure

```
photographers-portfolio-system/
│
├── backend/
│   ├── app.py                      # Main Flask entry point
│   ├── Procfile                    # Railway/Render deployment
│   ├── requirements.txt            # Python dependencies
│   ├── .env.example                # Environment variable template
│   ├── routes/
│   │   ├── auth.py
│   │   ├── photographers.py
│   │   └── bookings.py
│   ├── middleware/
│   │   └── auth.py
│   ├── utils/
│   │   ├── constants.py
│   │   ├── validators.py
│   │   ├── jwt_utils.py
│   │   └── supabase_client.py
│   └── scripts/
│       └── backfill_user.py        # Migrate pre-auth-fix users
│
├── frontend/
│   ├── index.html                  # Home / search page
│   ├── login.html
│   ├── register.html
│   ├── photographer-profile.html     # Public profile + booking
│   ├── customer-dashboard.html
│   ├── photographer-dashboard.html
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── api.js                  # HTTP client, auth helpers, formatting
│   │   ├── auth.js                 # Login/register handlers
│   │   ├── search.js               # Search, filter, infinite scroll
│   │   ├── booking.js              # Public profile + booking modal
│   │   └── dashboard.js            # Customer + photographer dashboards
│   ├── assets/
│   │   └── pixora-logo.jpeg
│   └── vercel.json                 # Vercel deployment config
│
├── supabase_schema.sql             # Full database schema + RLS + storage
├── supabase_migration_auth.sql     # Auth columns migration (existing DBs)
├── migrations/
│   └── add_profile_image_url.sql   # Profile photo column migration
├── run-local.sh                    # One-command local startup script
├── README.md                       # Quick start guide
├── Pixora-PRD.md                   # Original product requirements
└── Pixora-Documentation.md         # This document
```

---

## 8. Database Design

### Entity-Relationship Overview

```
auth.users (Supabase managed)
    │
    │ 1:1
    ▼
profiles ──────────────────────────────────────────────┐
    │                                                  │
    │ 1:N                                              │ 1:N
    ▼                                                  ▼
packages                                          portfolio_images
    │
    │ referenced by
    ▼
bookings ◄──── customer_id (profiles)
         ◄──── photographer_id (profiles)
```

### Table: `profiles`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | UUID | PK, FK → auth.users | User identity |
| `email` | TEXT | UNIQUE | Login email |
| `password_hash` | TEXT | — | bcrypt hash for login |
| `full_name` | TEXT | NOT NULL | Display name |
| `role` | TEXT | NOT NULL, CHECK | `customer` or `photographer` |
| `district` | TEXT | NOT NULL | Sri Lankan district |
| `bio` | TEXT | DEFAULT '' | Photographer description |
| `profile_image_url` | TEXT | DEFAULT '' | Profile photo public URL |
| `average_rating` | NUMERIC | DEFAULT 5.0 | Rating (display only in v1) |
| `created_at` | TIMESTAMPTZ | DEFAULT NOW() | Record creation time |

### Table: `packages`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | BIGINT | PK, IDENTITY | Auto-increment ID |
| `photographer_id` | UUID | FK → profiles, CASCADE | Owner |
| `package_name` | TEXT | NOT NULL | e.g. "Wedding Basic" |
| `description` | TEXT | DEFAULT '' | Package details |
| `price_lkr` | NUMERIC | NOT NULL, CHECK > 0 | Price in Sri Lankan Rupees |
| `created_at` | TIMESTAMPTZ | DEFAULT NOW() | Record creation time |

### Table: `bookings`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | BIGINT | PK, IDENTITY | Auto-increment ID |
| `customer_id` | UUID | FK → profiles | Booking customer |
| `photographer_id` | UUID | FK → profiles | Target photographer |
| `package_id` | BIGINT | FK → packages | Selected package |
| `event_date` | DATE | NOT NULL | Scheduled event date |
| `status` | TEXT | DEFAULT 'Pending' | Pending / Confirmed / Declined |
| `created_at` | TIMESTAMPTZ | DEFAULT NOW() | Record creation time |

### Table: `portfolio_images`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | BIGINT | PK, IDENTITY | Auto-increment ID |
| `photographer_id` | UUID | FK → profiles, CASCADE | Owner |
| `image_url` | TEXT | NOT NULL | Public Supabase Storage URL |
| `uploaded_at` | TIMESTAMPTZ | DEFAULT NOW() | Upload timestamp |

### Storage Bucket: `portfolio-images`

| Setting | Value |
|---|---|
| Name | `portfolio-images` |
| Access | Public read |
| Path pattern | `{user_id}/{filename}` |
| Profile photo path | `{user_id}/profile.{ext}` |
| Max upload size | 16 MB (Flask `MAX_CONTENT_LENGTH`) |
| Allowed types | jpg, jpeg, png, webp |

### Row Level Security (RLS)

RLS is enabled on all application tables. Policies allow:

- **Public read** on profiles, packages, and portfolio images
- **Users update own profile** only
- **Photographers manage own** packages and portfolio
- **Customers create bookings**; photographers update booking status
- **Customers/photographers view own** bookings only

> **Note:** The Flask backend uses the **service role key** for write operations, bypassing RLS at the API layer. RLS provides an additional security layer for direct Supabase client access.

---

## 9. Authentication & Security

### Password Security

- Passwords are hashed with **Werkzeug's bcrypt** (`generate_password_hash` / `check_password_hash`)
- Plaintext passwords are **never stored** in the database
- `password_hash` is excluded from all API responses

### JWT Token Structure

```json
{
  "sub": "<user-uuid>",
  "email": "user@example.com",
  "role": "customer",
  "exp": "<7 days from issue>",
  "iat": "<issue timestamp>"
}
```

- Algorithm: **HS256**
- Secret: `SECRET_KEY` environment variable
- Expiry: **7 days**
- Storage: `localStorage` key `pixora_token`

### Role-Based Access Control

| Route Pattern | Required Role |
|---|---|
| `/api/bookings` POST | customer |
| `/api/customer/bookings` GET | customer |
| `/api/photographer/*` | photographer |
| `/api/bookings/{id}/accept` PUT | photographer |
| `/api/bookings/{id}/decline` PUT | photographer |

Unauthorized access returns **401** (no token / invalid token) or **403** (wrong role).

### Additional Security Measures

- Server-side validation on all form inputs (not just client-side)
- Package ownership verified before booking creation
- Photographer can only accept/decline their own bookings
- Duplicate booking prevention per customer-photographer-date
- CORS restricted to configured frontend origins
- Service role key used only on the backend — never exposed to the browser
- File upload type validation (extension whitelist)

---

## 10. API Reference

**Base URL (local):** `http://localhost:5000`  
**Base URL (production):** Set via `window.PIXORA_API_URL` or `frontend/js/api.js`

**Authentication header (protected routes):**
```
Authorization: Bearer <jwt_token>
```

---

### Auth Endpoints

#### `POST /api/auth/register`

Register a new user.

**Request body:**
```json
{
  "full_name": "John Doe",
  "email": "john@example.com",
  "password": "securepass123",
  "district": "Colombo",
  "role": "customer"
}
```

**Response (201):**
```json
{
  "message": "Registration successful. Please log in.",
  "user_id": "uuid-here"
}
```

---

#### `POST /api/auth/login`

Authenticate and receive a JWT.

**Request body:**
```json
{
  "email": "john@example.com",
  "password": "securepass123"
}
```

**Response (200):**
```json
{
  "token": "eyJ...",
  "user": {
    "id": "uuid",
    "email": "john@example.com",
    "full_name": "John Doe",
    "role": "customer",
    "district": "Colombo"
  }
}
```

---

#### `POST /api/auth/logout`

Requires authentication. Clears session client-side.

**Response (200):**
```json
{ "message": "Logged out successfully" }
```

---

#### `GET /api/auth/me`

Returns the currently authenticated user's profile.

**Response (200):**
```json
{ "user": { ...profile fields } }
```

---

#### `GET /api/auth/districts`

Returns the list of supported Sri Lankan districts.

**Response (200):**
```json
{ "districts": ["Colombo", "Kandy", "Galle", ...] }
```

---

### Public Photographer Endpoints

#### `GET /api/photographers/search`

Search and filter photographers.

**Query parameters:**

| Param | Type | Default | Description |
|---|---|---|---|
| `district` | string | — | Filter by district (optional) |
| `sort` | string | `high_ranking` | `cheapest`, `high_ranking`, `most_preferred` |
| `page` | integer | 1 | Page number |
| `limit` | integer | 9 | Results per page (max 50) |

**Response (200):**
```json
{
  "photographers": [
    {
      "id": "uuid",
      "full_name": "Jane Photographer",
      "district": "Jaffna",
      "bio": "...",
      "average_rating": 5.0,
      "starting_from_lkr": 85000,
      "confirmed_bookings_count": 3,
      "thumbnail_url": "https://..."
    }
  ],
  "total": 12,
  "page": 1,
  "limit": 9,
  "has_more": true
}
```

---

#### `GET /api/photographers/{id}`

Full public photographer profile.

#### `GET /api/photographers/{id}/packages`

List packages for a photographer (sorted by price ascending).

#### `GET /api/photographers/{id}/portfolio`

List portfolio images for a photographer (sorted by upload date descending).

---

### Photographer Protected Endpoints

All require `Authorization: Bearer <token>` and `role = photographer`.

| Method | Endpoint | Description |
|---|---|---|
| PUT | `/api/photographer/profile` | Update name, bio, district |
| POST | `/api/photographer/profile/photo` | Upload profile photo (multipart) |
| DELETE | `/api/photographer/profile/photo` | Remove profile photo |
| GET | `/api/photographer/portfolio` | List own portfolio images |
| POST | `/api/photographer/portfolio/upload` | Upload portfolio images (multipart) |
| DELETE | `/api/photographer/portfolio/{image_id}` | Delete a portfolio image |
| GET | `/api/photographer/packages` | List own packages |
| POST | `/api/photographer/packages` | Create a package |
| PUT | `/api/photographer/packages/{id}` | Update a package |
| DELETE | `/api/photographer/packages/{id}` | Delete a package |
| GET | `/api/photographer/bookings` | List all bookings for this photographer |

---

### Customer Protected Endpoints

All require `Authorization: Bearer <token>` and `role = customer`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/bookings` | Create a booking request |
| GET | `/api/customer/bookings` | List own booking history |

**Create booking body:**
```json
{
  "photographer_id": "uuid",
  "package_id": 1,
  "event_date": "2026-06-15"
}
```

---

### Booking Management (Photographer)

| Method | Endpoint | Description |
|---|---|---|
| PUT | `/api/bookings/{id}/accept` | Set status to Confirmed |
| PUT | `/api/bookings/{id}/decline` | Set status to Declined |

Only **Pending** bookings can be updated. Returns enriched booking object with customer name, package details, and price.

---

### Health Check

#### `GET /api/health`

```json
{ "status": "ok", "service": "Pixora API" }
```

---

## 11. Frontend Architecture

### Page Map

| Page | File | Access | Purpose |
|---|---|---|---|
| Home / Search | `index.html` | Public | Hero, filters, photographer grid |
| Login | `login.html` | Public | Email + password sign in |
| Register | `register.html` | Public | Account creation with role selection |
| Photographer Profile | `photographer-profile.html?id=` | Public | Bio, portfolio, packages, booking |
| Customer Dashboard | `customer-dashboard.html` | Customer | Booking history with status badges |
| Photographer Dashboard | `photographer-dashboard.html` | Photographer | Tabbed: Bookings, Portfolio, Packages, Profile |

### JavaScript Module Responsibilities

| Module | Responsibility |
|---|---|
| `api.js` | HTTP client (`apiRequest`), auth state (`localStorage`), LKR/date formatting, navbar, route guards |
| `auth.js` | Registration and login form handlers, district dropdown population |
| `search.js` | Photographer search, filter, infinite scroll pagination |
| `booking.js` | Public profile loading, portfolio/packages rendering, booking modal |
| `dashboard.js` | Customer bookings list, photographer dashboard tabs and CRUD |

### Client-Side Auth State

| Key | Storage | Content |
|---|---|---|
| `pixora_token` | localStorage | JWT access token |
| `pixora_user` | localStorage | Serialized user object (id, role, name, etc.) |

Protected pages call `requireAuth(['role'])` on load. Unauthenticated users are redirected to `login.html?redirect=<current-url>`.

### API Communication Pattern

```javascript
const data = await apiRequest('/api/photographers/search?district=Jaffna&sort=cheapest', {
  method: 'GET'
})

// Protected request (token attached automatically)
await apiRequest('/api/bookings', {
  method: 'POST',
  body: JSON.stringify({ photographer_id, package_id, event_date })
})
```

---

## 12. UI / UX Design

### Brand Identity

| Element | Value |
|---|---|
| Primary blue | `#007BFF` |
| Primary purple | `#9D50BB` |
| Text dark | `#2C3E50` |
| Background | `#F8FAFC` / gray-50 |
| Gradient | Blue → Purple (135deg) |
| Font | Inter (Google Fonts) |
| Logo | Pixora "P" icon with pixel effect |

### Component Library (Custom CSS)

| Class | Usage |
|---|---|
| `.btn-primary` | Gradient action buttons |
| `.btn-outline` | Secondary bordered buttons |
| `.btn-success` / `.btn-danger` | Accept / Decline actions |
| `.form-input` / `.form-label` | Form fields |
| `.card` | Content cards with hover elevation |
| `.status-badge` | Pending (yellow), Confirmed (green), Declined (red) |
| `.alert-error` / `.alert-success` | Inline feedback messages |
| `.page-layout` / `.page-main` | Sticky footer layout |
| `.pixora-gradient-text` | Gradient text for branding |

### Responsive Design

- Mobile-first layout using Tailwind CSS grid and flex utilities
- Photographer grid: 1 column (mobile) → 2 (tablet) → 3 (desktop)
- Dashboard tabs scroll horizontally on small screens
- Booking modal is centered with max-width constraint

---

## 13. Validation Rules

| Field | Client | Server | Rule |
|---|---|---|---|
| Email | ✓ | ✓ | Valid format, unique |
| Password | ✓ | ✓ | Minimum 8 characters |
| Full Name | ✓ | ✓ | Non-empty, min 2 chars |
| District | ✓ | ✓ | Must be in predefined list |
| Role | ✓ | ✓ | `customer` or `photographer` |
| Package Price | ✓ | ✓ | Numeric, greater than 0 |
| Event Date | ✓ | ✓ | Today or future date |
| Package Name | ✓ | ✓ | Non-empty string |
| Image Upload | ✓ | ✓ | jpg, jpeg, png, webp only |

---

## 14. Environment Configuration

### Backend `.env` Variables

| Variable | Required | Description |
|---|---|---|
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_KEY` | Yes | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Service role key (backend only) |
| `SECRET_KEY` | Yes | JWT signing secret (random string) |
| `FLASK_DEBUG` | No | `true` for development |
| `PORT` | No | Server port (default: 5000) |
| `FRONTEND_URL` | No | CORS allowed origin |

### Example `.env`

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SECRET_KEY=your-random-secret-key
FLASK_DEBUG=true
PORT=5000
FRONTEND_URL=http://localhost:5000
```

---

## 15. Local Development

### Prerequisites

- Python 3.10+
- Supabase account (free tier)
- Git

### Setup Steps

1. **Create Supabase project** and run `supabase_schema.sql` in SQL Editor
2. **Copy environment file:** `cp backend/.env.example backend/.env` and fill in credentials
3. **Start the server:**

```bash
chmod +x run-local.sh
./run-local.sh
```

4. Open **http://localhost:5000**

Flask serves both the API and frontend on a single port for simplified local testing.

### Test Flow Checklist

- [ ] Register a photographer account
- [ ] Add service packages and upload portfolio images
- [ ] Edit profile bio and upload profile photo
- [ ] Logout and register a customer account
- [ ] Search photographers with district filter and sort options
- [ ] View photographer profile and submit a booking
- [ ] Login as photographer → accept the booking
- [ ] Login as customer → verify Confirmed status appears

### Utility Scripts

**Backfill auth for users registered before the JWT migration:**

```bash
cd backend
source venv/bin/activate
python scripts/backfill_user.py user@example.com 'TheirPassword'
```

---

## 16. Deployment Guide

### Backend (Railway / Render)

1. Push repository to GitHub
2. Create a new web service pointing to `backend/`
3. Set all environment variables from `.env.example`
4. Start command: `python app.py`
5. Note the deployed URL (e.g. `https://pixora-api.railway.app`)

### Frontend (Vercel)

1. Import the `frontend/` directory into Vercel
2. Set the production API URL before loading `api.js`:

```html
<script>window.PIXORA_API_URL = 'https://your-backend-url.railway.app'</script>
<script src="js/api.js"></script>
```

3. Update `FRONTEND_URL` in backend env to your Vercel URL for CORS

### Supabase (Production)

- Use the same Supabase project for local and production
- Ensure `portfolio-images` bucket is public
- Keep service role key server-side only

---

## 17. Out of Scope & Future Enhancements

The following are **not implemented in v1** but documented for future scalability:

| Feature | Notes |
|---|---|
| Online payment gateway | PayHere / WebXpay integration planned for future iterations |
| Email / SMS notifications | Booking status alerts |
| Review & rating submission | `average_rating` column exists; submission UI not built |
| Admin panel | Platform administration |
| Real-time chat | Customer ↔ photographer messaging |
| Availability calendar | Photographer schedule management |
| Mobile app | React Native cross-platform client |

### Planned Scalability Statement

> *"Subsequent development iterations of Pixora will scale to include automated webhook triggers connecting to local LKR payment gateways such as PayHere or WebXpay, enabling fully integrated cashless transactions within the platform."*

---

## Appendix A — Supported Sri Lankan Districts

Colombo, Kandy, Galle, Jaffna, Matara, Kurunegala, Anuradhapura, Ratnapura, Badulla, Batticaloa, Trincomalee, Ampara, Kalutara, Gampaha, Mannar, Vavuniya, Mullaitivu, Kilinochchi, Polonnaruwa, Monaragala, Hambantota, Puttalam, Kegalle, Nuwara Eliya, Matale

---

## Appendix B — Booking Status State Machine

```
                    ┌──────────┐
         create     │          │
    ───────────────►│  Pending │
                    │          │
                    └──┬───┬───┘
                       │   │
              accept   │   │  decline
                       │   │
                       ▼   ▼
              ┌────────────┐  ┌────────────┐
              │ Confirmed  │  │  Declined  │
              └────────────┘  └────────────┘
                   (final)         (final)
```

- **Pending:** Initial state after customer submits booking
- **Confirmed:** Photographer accepted — offline payment expected
- **Declined:** Photographer declined — no further action

---

*Document generated for the Pixora Photographer Marketplace System — v1.0*
