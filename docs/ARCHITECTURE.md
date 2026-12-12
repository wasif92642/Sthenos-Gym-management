# Architecture

```
frontend/ (React 18 + Vite)          backend/ (Express + MySQL)
  pages/, components/      HTTP/JSON    routes/ → controllers/ → config/db (mysql2 pool)
  context/ (auth, theme,  ─────────▶   middleware/ (auth, audit, upload, validate)
  i18n, alerts)           /api         services/ (ai, aiConfig, automation, snapshot, audit)
  services/api.js (axios)              utils/ (analytics, totp, secretBox, phone, fee helpers)
```
In development Vite proxies `/api` and `/uploads` to port 5000. In Docker, nginx serves the build and proxies the same paths to the API.

## Backend
- **Request path:** `rate limit → auditMutations → route → authenticate → authorize(roles) → validate → controller`. Controllers use parameterised SQL only.
- **Audit log** (`middleware/audit.js`, `services/audit.js`): after a successful state-changing request it records user, action (`entity.verb`), target id, status and IP. Request bodies are deliberately never stored. Auth events (login, failure, lockout, 2FA) are written by the auth controller.
- **Auth:** bcrypt (cost 12), JWT, 5 failed attempts → 15-minute lock, optional TOTP (RFC 6238, no dependency). In production the server refuses to start with a weak `JWT_SECRET`.
- **Secrets at rest:** `utils/secretBox.js` is AES-256-GCM with a key derived from `JWT_SECRET` plus a per-purpose label (AI key, 2FA secret), so one blob can't be replayed as another.
- **Schema changes:** `database/schema.sql` creates fresh installs; `database/migrations.js` adds columns to older databases. `npm run seed` applies both and is safe to re-run.

## Payments
`services/stripe.js` is a small `fetch` client (Checkout Sessions, balance check) plus webhook signature verification; no SDK. `services/settle.js` is the single place that marks a fee paid, writes the receipt and raises the alert, so other gateways can reuse it. The webhook route is mounted before `express.json()` so the signature covers the exact raw bytes. `payment_links` ties a Checkout session to a fee; the first webhook to flip a link from `open` to `paid` wins, which makes retries and replays harmless.

## Memberships
`membership_freezes` records freezes. A frozen member is `suspended` (cannot check in or book). Fee generation creates dues that fall inside a freeze window as `waived`, and sync never overwrites `paid` or `waived` rows. `services/membership.js` resumes expired freezes from the automation tick.

## AI layer
`services/ai.js` exposes `ask({system, messages})` over three adapters (Anthropic, OpenAI, Gemini) using `fetch` against fixed provider URLs (no user-supplied URLs → no SSRF). `services/aiConfig.js` stores the provider, model and encrypted key. `services/snapshot.js` builds the aggregated gym snapshot sent to the provider (never ID numbers). `services/automation.js` runs every 30 minutes: rule-based alerts (no AI needed) and scheduled summaries.

## Frontend
- **Design system** lives in `src/index.css`: CSS variables for light/dark themes, one brand accent from Settings, logical properties for RTL. Prefer the existing classes (`card`, `kpi`, `table-container`, `list`, `badge`) over inline styles.
- **i18n:** `src/i18n/` flat key dictionaries; `t(key, vars)` falls back to English. Currency/locale formatting goes through `utils/format.js`.
- **Routing:** `App.jsx`; role-restricted pages use `RoleRoute`, and the sidebar filters items by role. The server is the source of truth for permissions.

## Testing
`backend/test/` uses the built-in `node:test` runner. Unit tests need nothing; `INTEGRATION=1` boots the real server against a seeded MySQL and covers auth, roles, lockout and the audit trail. The frontend currently has a build check only (see ROADMAP).
