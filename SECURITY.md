# Security Policy

STHENOS GYM stores personal data (names, phone numbers, ID numbers) and payment records, so we take security reports seriously.

## Reporting a vulnerability
**Please do not open a public issue.** Use GitHub's private reporting: *Security → Report a vulnerability* on this repository. Include steps to reproduce, the affected version or commit, and the impact you expect.

We aim to acknowledge reports within 5 days and to ship a fix or mitigation for confirmed issues as quickly as is practical. We will credit you in the release notes unless you prefer otherwise.

## Supported versions
Only the latest release on `main` receives security fixes.

## Hardening checklist for operators
- Set a random `JWT_SECRET` of 32+ characters. In production the server refuses to start otherwise. It also derives the keys that encrypt stored AI provider keys and 2FA secrets; rotating it requires re-entering them.
- Change the default `admin` password immediately (or set `ADMIN_INITIAL_PASSWORD` before the first run) and enable two-factor authentication for admin accounts.
- Serve the app over HTTPS and set `TRUST_PROXY` to the number of reverse proxies in front of the API so rate limiting and the audit log record real client IPs.
- Do not expose MySQL to the internet; use a dedicated database user instead of `root` outside the bundled Docker setup.
- Back up regularly (Audit Log → *Download full backup*, plus your database and `uploads/` volume) and test restores.
- Stripe keys are stored encrypted like AI keys. Use a restricted key where possible, keep the webhook signing secret set (unsigned or stale events are rejected), and test in Stripe test mode first.
- When an AI provider is connected, aggregated gym data (member names, fee amounts, risk scores; never ID numbers) is sent to that provider. Check this fits your privacy obligations.
