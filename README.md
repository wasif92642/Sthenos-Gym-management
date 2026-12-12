# STHENOS GYM — Customer Management System

An open-source gym management platform: members, monthly fees and receipts, attendance, finance, staff roles, multi-language UI, and optional AI (bring your own Claude, OpenAI or Gemini key) for alerts, summaries and reminders.

Created by **Dextor Technologies** and released under the [MIT License](LICENSE). Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

**Try it fast:** `docker compose up` (below), or follow Quick Start and run `npm run seed:demo` for realistic fictional data.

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

### Payments, memberships and growth
- **Online payments (Stripe)** — send a secure payment link (copy or WhatsApp) from Fee Management; when the payment succeeds Stripe calls the webhook and the fee is marked paid with a receipt. Cards are entered on Stripe's page only; your server never sees card data. Setup below.
- **Membership freeze / resume / change plan** from the member page (admin roles)
- **Classes** — weekly timetable, capacity, bookings and attendance
- **Leads** — enquiry pipeline (new → contacted → trial → joined) with follow-up dates and one-tap call / WhatsApp

### Security & administration
- **Audit log** (super admin) — who changed what and when; request bodies and passwords are never recorded
- **Two-factor authentication** (TOTP, any authenticator app) and **account lockout** after 5 failed sign-ins
- **Full data backup** download (JSON, excludes password hashes and secrets) and **restore** (atomic, with an automatic safety copy first)
- Encrypted AI keys and 2FA secrets, production refuses weak `JWT_SECRET`, first-run admin password via `ADMIN_INITIAL_PASSWORD`

### Operations
- **Attendance** — front-desk check-in by member code, phone or name (blocks inactive/suspended members, warns about overdue fees), live "in the gym now" list, 14-day traffic and peak-hour charts
- **Finance** — expense ledger by category, income vs expenses, net profit and margin, CSV export (admin roles)
- **Staff & roles** — create accounts, change roles, disable users, reset passwords (super admin only). `staff` cannot delete members or see finance.
- **Command palette** (`Ctrl/Cmd + K`) — jump to any page or member, light/dark mode, collapsible sidebar, notification centre

### International
- **5 interface languages** — English, اردو, العربية, Español, Français, with automatic RTL layout for Urdu/Arabic
- **Currency & formats** — 12 currencies, locale-aware number/date formatting, timezone and default phone country code (Settings → Language & Regional Settings)
- **WhatsApp / SMS reminders** — one-click payment reminders in any supported language; local phone numbers are converted to international format

### AI (bring your own key)
Connect **Claude, OpenAI or Gemini** from *AI Assistant → Connect AI* (admin roles). The key is encrypted at rest (AES-256-GCM) and is never sent back to the browser; it only works with the provider it was saved for.
- **Smart alerts** (no key needed) — overdue totals, members likely to leave, revenue dips, absent members, shown in the bell menu
- **Scheduled summaries** — daily (and Sunday weekly) business summaries, written by your AI when connected, rule-based otherwise
- **AI assistant** — chat with live gym data in any language; **reminder queue** for bulk WhatsApp/SMS; **workout plans**
- **Churn-risk scores & revenue forecast** — computed locally, always available

When AI is used, an aggregated snapshot (member names, fee amounts, risk scores — never CNIC/ID numbers) is sent to the provider you selected. Re-run `npm run seed` after updating to create the new tables.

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

## Docker (production-style)

```bash
cp .env.docker.example .env      # set DB_PASSWORD, JWT_SECRET (openssl rand -hex 32), ADMIN_INITIAL_PASSWORD
docker compose up -d --build
# open http://localhost:8080 and sign in as "admin" with ADMIN_INITIAL_PASSWORD
```
This starts MySQL, the API (which applies the schema and migrations on boot) and nginx serving the UI. Data lives in the `dbdata` and `uploads` volumes. Put it behind HTTPS (Caddy, Traefik or your cloud load balancer) for real use. *The compose files have not been exercised in CI yet — please report problems.*

## Stripe setup

1. In the Stripe dashboard (test mode first) copy the **secret key** (`sk_test_…`).
2. Add a webhook endpoint `https://YOUR-DOMAIN/api/payments/webhook` listening to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`; copy its **signing secret** (`whsec_…`). For local testing use the Stripe CLI: `stripe listen --forward-to localhost:5000/api/payments/webhook`.
3. In the app: **Settings → Online payments**, paste both, **Test connection**, tick **Enable**.
4. Set `FRONTEND_URL` to the public URL of the app (used for the post-payment pages).

Keys are encrypted at rest and never shown again. The gym's currency (Settings → Language & Regional) is the charge currency, so it must be one Stripe supports for your account. The webhook amount and currency are verified against the stored link before a fee is settled, and duplicate deliveries are ignored. *Tested with signed synthetic events; run a real test-mode payment before going live.*

## Demo data

```bash
npm run seed:demo        # 30 fictional members, 6 months of fees, 30 days of check-ins, expenses, classes, leads
npm run seed:demo -- --reset   # rebuild; only rows it created (codes DM…) are touched
```

## Tests

```bash
npm test                  # unit tests (no database)
npm run test:integration  # boots the API against the seeded database: auth, roles, lockout, audit
```

## Manual production build

```powershell
cd frontend
npm run build
cd ..\backend
npm start
```

Serve `frontend/dist` from your web server and proxy `/api` and `/uploads` to the API (see `frontend/nginx.conf`). Set `NODE_ENV=production`, a 32+ character `JWT_SECRET`, and `TRUST_PROXY` (number of proxies in front of the API).

## Security Notes

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities and an operator hardening checklist. In short: strong `JWT_SECRET`, change the default admin password and enable 2FA, HTTPS, do not expose MySQL, back up regularly, and note that uploaded files are served from `/uploads`.

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [API reference](docs/API.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Login / API errors | Check MySQL is running and `DB_PASSWORD` in `.env` is correct |
| Empty fees | Open **Fee Management** → **Sync Fees**, or register customers with valid dates |
| No alert sound | Click anywhere on the page once (browser autoplay), enable **Sound On** in the top bar |
| Session expired | Sign in again; sessions last 7 days by default |
| Too many requests | Wait a moment or increase `RATE_LIMIT_MAX` in `.env` and restart the API |

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Good first tasks are listed in the [roadmap](ROADMAP.md).

## License

[MIT](LICENSE) © Dextor Technologies
