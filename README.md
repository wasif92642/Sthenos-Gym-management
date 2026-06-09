# STHENOS GYM — Customer Management System

A full-stack gym management platform for member registration, monthly fee tracking, PDF documents, thermal receipts, customizable branding, and real-time fee alerts with sound notifications.

Built by **Dextor Technologies** for **STHENOS GYM**.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, Vite, React Router, Axios |
| Backend | Node.js, Express.js |
| Database | MySQL 8.0+ |
| Auth | JWT (7-day sessions), role-based access |
| PDF | PDFKit + drag-and-drop template designer |
| Uploads | Multer (photos, logos, alert sounds) |

## Features

### Members
- **Register Customer** — Full form with photo upload & webcam capture
- **Active / All Customers** — Search, filter, sort; quick search across name, phone, CNIC, code
- **Customer Detail** — Profile, registration PDF, fee history, custom fields
- **Dynamic Custom Fields** — Add/edit/remove registration fields from Settings (no code changes)
- **Package Types** — CRUD for membership packages with default monthly fees

### Fees & Payments
- **Monthly Fee Engine** — Fees generated from registration month; due day from **fee submission date**
- **Fee Management** — Global search (LIKE across all fields), advanced filters, sort, CSV export, sync
- **Mark as Paid** — Generates PDF invoice + thermal receipt (2" / 4")
- **Fee Alerts** — Due today & overdue lists with badge counts, toast notifications, and configurable sound

### Dashboard
- Revenue trend chart (last 6 months), collection rate ring, package breakdown
- Recent payments & registrations, fee health summary, quick-action buttons
- Clickable stat cards linking to relevant pages

### Branding & Settings
- **App logo** — Shown on login page and sidebar
- **Theme colors** — Primary, accent, backgrounds; reset to defaults
- **Alert sound** — Built-in tones (chime, beep, bell, urgent) or custom audio upload; duration & poll interval
- **Password change** for admin accounts

### PDF Designer
- Drag-and-drop designer for registration forms and fee receipts
- Page sizes: A4, 2-inch, 4-inch thermal
- Live preview and zoom

## Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [MySQL](https://www.mysql.com/) 8.0+

## Quick Start

### 1. Clone & install

```powershell
cd "STHENOS GYM"
npm run install:all
```

Or install each app separately:

```powershell
cd backend
npm install

cd ..\frontend
npm install
```

### 2. Configure environment

```powershell
cd backend
copy .env.example .env
```

Edit `backend/.env` with your MySQL password and a strong `JWT_SECRET`.

### 3. Database setup

```powershell
cd backend
npm run seed
```

This runs `database/schema.sql` (schema + seed data), creates the default admin, and inserts default PDF templates.

| Item | Value |
|------|--------|
| Username | `admin` |
| Password | `admin123` |

> Change the password after first login in **Settings**.

`npm run migrate` is an alias for `npm run seed` (safe to re-run; uses `ON DUPLICATE KEY` where applicable).

### 4. Run the app

**Terminal 1 — API:**

```powershell
cd backend
npm run dev
```

API: `http://localhost:5000`

**Terminal 2 — Frontend:**

```powershell
cd frontend
npm run dev
```

App: `http://localhost:5173`

From the project root you can also use:

```powershell
npm run dev:backend
npm run dev:frontend
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | API port | `5000` |
| `DB_HOST` | MySQL host | `localhost` |
| `DB_PORT` | MySQL port | `3306` |
| `DB_USER` | MySQL user | `root` |
| `DB_PASSWORD` | MySQL password | — |
| `DB_NAME` | Database name | `sthenos_gym` |
| `JWT_SECRET` | Token signing key | *(change in production)* |
| `JWT_EXPIRES_IN` | Session length | `7d` |
| `RATE_LIMIT_MAX` | Max requests per IP / 15 min | `2000` (dev) |
| `UPLOAD_DIR` | Upload folder name | `uploads` |
| `FRONTEND_URL` | CORS origin | `http://localhost:5173` |

## Project Structure

```
STHENOS GYM/
├── backend/
│   ├── config/           # Database, JWT, uploads
│   ├── controllers/      # Auth, customers, fees, settings, templates
│   ├── database/
│   │   └── schema.sql    # Full schema + seed (packages, gym settings)
│   ├── middleware/       # Auth, validation, file upload
│   ├── routes/           # API route definitions
│   ├── scripts/
│   │   └── seed.js       # Applies schema.sql + admin + PDF templates
│   ├── utils/            # Fee logic, PDF generator, template renderer
│   ├── uploads/          # photos/, pdfs/, invoices/, logos/, sounds/
│   └── server.js
├── frontend/
│   └── src/
│       ├── components/   # Layout, shared UI, alerts, photo capture
│       ├── context/      # Auth, theme, fee alerts
│       ├── pages/        # Dashboard, fees, customers, settings, PDF designer
│       ├── services/     # API client (axios)
│       └── utils/        # Alert sound helpers
├── package.json          # Root scripts (install:all, seed, dev:*)
└── README.md
```

## App Pages

| Route | Description |
|-------|-------------|
| `/login` | Admin login (uses custom logo & gym name) |
| `/` | Dashboard — stats, charts, recent activity, alerts |
| `/active-customers` | Active members list |
| `/register` | New customer registration |
| `/customers` | All customers with advanced filters |
| `/customers/:id` | Customer detail |
| `/fees` | Fee management, search, payments, alerts |
| `/pdf-designer` | PDF template designer |
| `/settings` | Logo, theme, alert sound, packages, custom fields, password |

## API Overview

Base URL: `http://localhost:5000/api`

### Public
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/public/gym-settings` | Theme, logo, gym name (no auth) |
| GET | `/health` | Health check |

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/login` | Login → JWT |
| GET | `/auth/profile` | Current admin |
| POST | `/auth/change-password` | Change password |

### Customers
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/customers` | List with search & filters |
| POST | `/customers` | Register (multipart) |
| GET | `/customers/:id` | Detail |
| PUT | `/customers/:id` | Update |
| PATCH | `/customers/:id/status` | Active / inactive / suspended |
| DELETE | `/customers/:id` | Delete |

### Fees
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/fees/dashboard` | Dashboard analytics |
| GET | `/fees/records` | Fee list with search, filters, summary |
| GET | `/fees/due-alerts` | Due today & overdue (`?sync=false` for light poll) |
| POST | `/fees/sync` | Full fee sync for all active members |
| POST | `/fees/:id/pay` | Mark paid + invoice PDF |
| POST | `/fees/:id/reprint` | Regenerate receipt PDF |

### Settings & Templates
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST/PUT/DELETE | `/settings/custom-fields` | Dynamic form fields |
| GET/POST/PUT/DELETE | `/settings/packages` | Package types |
| GET/PUT | `/templates/gym-settings` | Gym & alert settings |
| POST | `/templates/app-logo` | Upload application logo |
| POST | `/templates/alert-sound` | Upload custom alert audio |
| GET/POST/PUT/DELETE | `/templates` | PDF templates |
| POST | `/templates/preview` | Preview PDF layout |

All protected routes require `Authorization: Bearer <token>`.

## Fee Logic

- Fee records are created from the **registration month** through the current month for each active customer.
- **Due date** day-of-month comes from **fee submission date** (falls back to registration date).
- Status: `pending` → `overdue` (after due date) → `paid`.
- Background alert polling syncs lightly; full sync runs on demand or periodically.

## Thermal Printing

After payment, use **Print Receipt (2")** or **Print Receipt (4")**. The browser print dialog supports USB, Bluetooth, LAN, and wireless thermal printers. Select the correct paper size in the print dialog.

## Production Build

```powershell
cd frontend
npm run build

cd ..\backend
npm start
```

Serve the frontend `dist/` via your web server or configure the backend to serve static files. Set `NODE_ENV=production`, a strong `JWT_SECRET`, HTTPS, and restrict MySQL user permissions.

## Security Notes

- Change the default admin password immediately
- Use a long random `JWT_SECRET` in production
- Enable HTTPS; do not expose MySQL publicly
- Rate limiting is enabled (`RATE_LIMIT_MAX`); tune for your traffic
- Uploaded files live in `backend/uploads/` — serve through authenticated routes in production where possible

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Login / API errors | Check MySQL is running and `DB_PASSWORD` in `.env` is correct |
| Empty fees | Open **Fee Management** → **Sync Fees**, or register customers with valid dates |
| No alert sound | Click anywhere on the page once (browser autoplay), enable **Sound On** in the top bar |
| Session expired | Sign in again; sessions last 7 days by default |
| Too many requests | Wait a moment or increase `RATE_LIMIT_MAX` in `.env` and restart the API |

## License

Proprietary — Dextor Technologies / STHENOS GYM
