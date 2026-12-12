# Changelog

## Unreleased
- Redesigned UI: light/dark themes, grouped sidebar, command palette (Ctrl+K), notification centre
- New: attendance check-in, finance & expenses, staff & roles
- New: bring-your-own-key AI (Claude, OpenAI, Gemini) with smart alerts, scheduled summaries, reminder queue and workout plans
- New: five interface languages (en, ur, ar, es, fr) with RTL, 12 currencies, regional formats
- Security: audit log, TOTP two-factor authentication, account lockout, encrypted secrets, production secret check, backup export; the seed no longer resets the admin password
- New: Stripe online payments (hosted Checkout links, signed webhook marks fees paid and issues the receipt), keys encrypted at rest
- New: membership freeze/resume (auto-resume, fees waived) and plan change; backup restore with automatic safety copy; class timetable with bookings and capacity; lead pipeline; staff 2FA/unlock controls
- Fix: fee sync no longer resurrects waived fees
- Ops: Docker Compose deployment, GitHub Actions CI, automated tests, demo-data seeder
