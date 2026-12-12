# Roadmap

Ideas welcome as issues. Items marked 🟢 are good first contributions.

## Shipped
Member & fee management, thermal receipts, PDF designer, attendance, expenses/finance, staff roles, audit log, 2FA + lockout, backup **and restore**, five UI languages with RTL, bring-your-own-key AI (Claude / OpenAI / Gemini) with alerts and summaries, **Stripe payment links with signed webhooks**, **membership freeze / plan change**, **class timetable and bookings**, **lead pipeline**, Docker deployment, CI.

## Next
- 🟢 Translate the older pages (customer forms, fee table, settings) and add more languages
- 🟢 Show payment-link status on the fee row; auto-attach the link to WhatsApp reminders
- Recurring card-on-file billing (Stripe subscriptions / saved payment methods) and refunds
- Local payment gateways (JazzCash, Easypaisa, Razorpay, …) behind the same `settleFee` interface
- Member portal / PWA: own fees and attendance, QR check-in pass, class booking
- WhatsApp Business API and email delivery (today reminders open wa.me / SMS links)
- Class waitlists, trainer accounts and commission
- Retail / POS (supplements, day passes)
- Door access / turnstile integration
- Multi-branch and multi-tenant SaaS mode
- Recovery codes for 2FA; session management ("sign out everywhere")
- Frontend tests (Vitest + Testing Library) and end-to-end tests (Playwright)
