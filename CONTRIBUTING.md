# Contributing to STHENOS GYM

Thanks for helping! Bug reports, docs, translations, tests and features are all welcome.

## Quick setup
```bash
git clone <your-fork-url> && cd STHENOS-GYM
npm run install:all
cp backend/.env.example backend/.env     # set DB_PASSWORD and JWT_SECRET
npm run seed                             # creates the schema and the first admin
npm run seed:demo --prefix backend       # optional: realistic fictional demo data
npm run dev:backend                      # http://localhost:5000
npm run dev:frontend                     # http://localhost:5173  (login: admin / admin123)
```
Requirements: Node 18.18+ and MySQL 8. Prefer containers? `docker compose up` (see README).

## Before you open a pull request
```bash
npm test --prefix backend                      # unit tests, no database needed
npm run test:integration --prefix backend        # full API tests, needs the seeded database
npm run build --prefix frontend                # must compile
```
CI runs the same commands. New behaviour should come with a test; bug fixes should include a test that fails without the fix.

## Pull request guidelines
- One focused change per PR; link the issue it closes. For anything large, open an issue first to agree on the approach.
- Keep the existing style: CommonJS in `backend/`, function components and hooks in `frontend/`, 2-space indent (`.editorconfig`).
- **Database changes:** edit `backend/database/schema.sql` for new installs *and* add the column to `backend/database/migrations.js` so existing installs upgrade.
- **UI strings:** add keys to `frontend/src/i18n/` (English is required; other languages fall back to English). Use CSS variables from `index.css` and logical properties (`margin-inline-start`) so RTL languages keep working. No new hard-coded colours.
- **Security-sensitive code** (auth, AI keys, uploads, SQL): use parameterised queries, never log or return secrets, and never record request bodies in the audit log.
- Never commit `.env` files, real member data or API keys.

## Good first issues
Look for the `good first issue` label, or pick from [ROADMAP.md](ROADMAP.md). Translating a language into the UI or the older pages that are still English-only is a great first contribution.

## Reporting bugs and ideas
Use the issue templates. For security problems follow [SECURITY.md](SECURITY.md) instead of opening an issue.

By contributing you agree that your work is released under the [MIT License](LICENSE) and that you will follow the [Code of Conduct](CODE_OF_CONDUCT.md).
