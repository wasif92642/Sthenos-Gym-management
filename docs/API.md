# API reference

Base path `/api`. All routes except `POST /auth/login` and `GET /health` need `Authorization: Bearer <JWT>`. Responses are `{ success, data?, message? }`; validation errors return `400` with an `errors` array.

Roles: `super_admin` ⊃ `admin` ⊃ `staff`. "admin+" means `admin` or `super_admin`.

## Auth — `/auth`
| Method | Path | Notes |
|---|---|---|
| POST | `/login` | `{ username, password, totp? }`. `403 {code:"TOTP_REQUIRED"}` when 2FA is on and no code was sent; `423` when locked (5 failures → 15 min); `401` otherwise |
| GET | `/profile` | Current user (includes `twoFactorEnabled`) |
| POST | `/change-password` | `{ currentPassword, newPassword }` (min 8 chars) |
| POST | `/2fa/setup` | Returns `{ secret, otpauthUri }`; not active until confirmed |
| POST | `/2fa/enable` | `{ code }` confirms enrolment |
| POST | `/2fa/disable` | `{ password, code }` |

Admins can unlock a locked account or reset someone's 2FA with `PATCH /staff/:id { unlock: true }` / `{ reset_2fa: true }`.

## Members — `/customers`
`GET /` (filters: `search, name, phone, cnic, package, status, feeStatus, from, to, sortBy`) · `GET /:id` · `POST /` (multipart, optional `photo`) · `PUT /:id` · `PATCH /:id/status` · `DELETE /:id` (admin+)

## Fees — `/fees`
`GET /dashboard` · `GET /records` · `GET /pending` · `GET /due-alerts` · `POST /sync` · `GET /alerts` · `PATCH /alerts/:id/read` · `POST /:id/pay` · `POST /:id/reprint`

## Settings — `/settings`, `/templates`
Custom form fields and packages (`/settings/custom-fields`, `/settings/packages`; writes are admin+). PDF templates, gym settings, logo and alert sound under `/templates` (writes are admin+).

## Attendance — `/attendance`
`GET /?date=YYYY-MM-DD` · `GET /stats` · `POST /check-in` `{ customer_id | code }` (code matches member code, phone or ID; `403` for non-active members, `409` if already inside) · `POST /:id/check-out`

## Finance — `/expenses` (admin+)
`GET /` · `GET /summary` · `POST /` `{ category, amount, expense_date, description?, payment_method? }` · `DELETE /:id`

## Staff — `/staff` (super_admin)
`GET /` · `POST /` · `PATCH /:id` `{ role?, is_active?, password?, full_name?, unlock?, reset_2fa? }`. You cannot deactivate or demote yourself.

## AI — `/ai`
| Method | Path | Notes |
|---|---|---|
| GET | `/status` · `/insights` | Insights are computed locally (churn risk, forecast); no AI key needed |
| POST | `/chat` · `/reminder` · `/reminders/bulk` · `/workout-plan` | Rate limited; need a connected provider |
| GET/PUT | `/config` | admin+. Provider, model, automation toggles; the API key is write-only and never returned |
| DELETE | `/config/key` · POST `/config/test` | admin+ |
| GET/POST | `/summaries` | List / generate (POST is admin+) |
| GET | `/notifications` · POST `/notifications/read-all` · PATCH `/notifications/:id/read` | |
| POST | `/automation/run` | admin+, runs alerts and due summaries now |

## Payments (Stripe) — `/payments`
| Method | Path | Notes |
|---|---|---|
| GET | `/status` | `{ enabled }` for any signed-in user (decides whether the UI shows "Pay link") |
| GET/PUT | `/config` | admin+. Keys are write-only; response has `enabled, hasKey, keyHint, mode (test/live), hasWebhookSecret` |
| DELETE | `/config/keys` · POST `/config/test` | admin+ |
| POST | `/fees/:id/link` | Creates (or reuses for ~20h) a Stripe Checkout link for an unpaid fee; returns `url`, `whatsappUrl` |
| POST | `/webhook` | **Public**, called by Stripe. Verifies the `Stripe-Signature` HMAC over the raw body (5-minute tolerance), checks amount and currency against the stored link, and settles the fee exactly once |

## Memberships — `/memberships` (admin+)
`GET /freezes` · `POST /:customerId/freeze` `{ days (1-90), reason? }` (member becomes `suspended`; pending fees due in the window are waived, overdue ones stay owed; auto-resumes) · `POST /:customerId/unfreeze` · `POST /:customerId/change-plan` `{ package_type_id, monthly_fee? }` (upcoming pending fees get the new price)

## Leads — `/leads`
`GET /` · `POST /` · `PATCH /:id` (`status`: new, contacted, trial, won, lost) · `DELETE /:id` (admin+)

## Classes — `/classes`
`GET /schedule?from=` (next 7 days with booked counts) · `POST /` and `PATCH /:id` (admin+) · `GET /:id/bookings?date=` · `POST /:id/book` `{ customer_id, session_date }` (409 when full or duplicate; active members only; date must match the class weekday) · `POST /bookings/:id/cancel` · `POST /bookings/:id/attend`

## Administration — `/admin` (super_admin)
`GET /audit?entity=&action=&admin=&from=&to=&limit=&offset=` · `GET /backup` (JSON download, 10/hour; excludes password hashes and secrets) · `POST /restore` `{ backup, confirm: "RESTORE" }` (5/hour; atomic; saves `uploads/backups/pre-restore-*.json` first; staff accounts untouched)

## Health
`GET /health` (public).
