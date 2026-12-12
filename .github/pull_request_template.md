## What and why
<!-- Link the issue: Closes #123 -->

## How it was tested
- [ ] `npm test --prefix backend`
- [ ] `npm run test:integration --prefix backend` (if the API changed)
- [ ] `npm run build --prefix frontend`
- [ ] Checked in the browser (light + dark; RTL if layout changed)

## Checklist
- [ ] Schema changes are in both `schema.sql` and `migrations.js`
- [ ] New UI text uses i18n keys
- [ ] No secrets, real member data or request bodies are logged or committed
- [ ] Docs updated (README / docs) if behaviour changed
