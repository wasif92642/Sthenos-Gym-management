# STHENOS GYM — Customer Management System

A full-stack gym customer management application with admin portal, customer registration, fee tracking, PDF generation, thermal receipt printing, and real-time fee alerts.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, Vite, React Router |
| Backend | Node.js, Express.js |
| Database | MySQL |
| Auth | JWT with role-based access control |
| PDF | PDFKit |
| File Upload | Multer |

## Features

- **Admin Login** — Secure JWT authentication with role-based access (super_admin, admin, staff)
- **Active Customers** — Search, filter, sort, and manage active members
- **Register Customer** — Full registration form with photo upload & webcam capture
- **Dynamic Custom Fields** — Add/update/remove form fields from Settings without code changes
- **PDF Registration Form** — Auto-generated on registration, stored locally, viewable on customer detail page
- **All Customers** — Advanced filters (name, phone, CNIC, package, fee status, date range, status)
- **Fee Management** — Monthly fee tracking based on registration date, mark as paid, generate invoices
- **Thermal Receipts** — 2-inch and 4-inch receipt printing via browser (USB, Bluetooth, LAN, wireless)
- **Dashboard Alerts** — Due today & overdue fee notifications with sound alerts
- **Responsive UI** — Clean dark theme, mobile-friendly sidebar

## Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [MySQL](https://www.mysql.com/) 8.0+

## Setup

### 1. Database

Create the database and seed default data:

```bash
# Start MySQL, then from project root:
cd backend
copy .env.example .env
# Edit .env with your MySQL credentials

npm install
npm run seed
```

Default admin credentials:
- **Username:** `admin`
- **Password:** `admin123`

> Change the password immediately after first login via Settings.

### 2. Backend

```bash
cd backend
npm install
npm run dev
```

API runs at `http://localhost:5000`

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

App runs at `http://localhost:5173`

## Environment Variables

Copy `backend/.env.example` to `backend/.env`:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=sthenos_gym
JWT_SECRET=your_secret_key
FRONTEND_URL=http://localhost:5173
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Admin login |
| GET | `/api/auth/profile` | Get current admin profile |
| GET | `/api/customers` | List customers (with filters) |
| POST | `/api/customers` | Register new customer |
| GET | `/api/customers/:id` | Customer detail |
| GET | `/api/fees/dashboard` | Dashboard statistics |
| GET | `/api/fees/pending` | Pending fee records |
| POST | `/api/fees/:id/pay` | Mark fee as paid + generate invoice |
| GET | `/api/settings/custom-fields` | Get active custom fields |
| POST | `/api/settings/custom-fields` | Create custom field |

## Project Structure

```
STHENOS GYM/
├── backend/
│   ├── config/         # DB, JWT, uploads config
│   ├── controllers/    # Route handlers
│   ├── database/       # schema.sql — full schema + seed data
│   ├── middleware/     # Auth, validation, upload
│   ├── routes/         # API routes
│   ├── scripts/        # seed.js
│   ├── utils/          # PDF generator, fee helpers
│   ├── uploads/        # Photos, PDFs, invoices (auto-created)
│   └── server.js
├── frontend/
│   └── src/
│       ├── components/ # Layout, PhotoCapture, etc.
│       ├── pages/      # All app pages
│       ├── services/   # API client
│       └── context/    # Auth context
```

## Thermal Printing

After marking a fee as paid, use **Print Receipt (2inch)** or **Print Receipt (4inch)** buttons. The browser print dialog supports:

- USB thermal printers
- Bluetooth printers (via OS pairing)
- Network/LAN printers
- Wireless printers

Select your thermal printer in the print dialog and set paper size accordingly.

## Security Notes

- Change default admin password on first login
- Set a strong `JWT_SECRET` in production
- Use HTTPS in production
- Restrict database user permissions
- Keep `uploads/` directory outside public web root in production (served via authenticated routes)

## License

Proprietary — Dextor Technologies / STHENOS GYM
