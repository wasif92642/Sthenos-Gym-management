/**
 * End-to-end API test. Needs a seeded MySQL (npm run seed) and is skipped unless INTEGRATION=1.
 *   INTEGRATION=1 npm test
 * It boots the real server on a spare port. Test accounts it creates are disabled afterwards.
 */
require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') });
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const path = require('node:path');

const enabled = process.env.INTEGRATION === '1';
const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}/api`;
const ADMIN_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD || 'admin123';

let server;
let token;
const suffix = Date.now().toString(36);
const staffUser = `ci_staff_${suffix}`;
const staffPass = 'CorrectHorse9';

async function api(method, url, { body, auth = token } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json };
}

test.before(async () => {
  if (!enabled) return;
  server = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), RATE_LIMIT_MAX: '100000', AUTH_RATE_LIMIT_MAX: '100000' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i += 1) {
    try { if ((await fetch(`${BASE}/health`)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('server did not start');
});

test.after(() => { if (server) server.kill(); });

const it = (name, fn) => test(name, { skip: !enabled && 'set INTEGRATION=1 to run' }, fn);

it('rejects protected routes without a token', async () => {
  assert.equal((await api('GET', '/customers', { auth: null })).status, 401);
  assert.equal((await api('GET', '/staff', { auth: null })).status, 401);
});

it('rejects a wrong password with a generic message', async () => {
  const r = await api('POST', '/auth/login', { body: { username: 'no-such-user', password: 'x' }, auth: null });
  assert.equal(r.status, 401);
  assert.equal(r.json.message, 'Invalid credentials.');
});

it('logs in as the seeded super admin', async () => {
  const r = await api('POST', '/auth/login', { body: { username: 'admin', password: ADMIN_PASSWORD }, auth: null });
  assert.equal(r.status, 200, 'seeded admin login failed - was the password changed?');
  token = r.json.data.token;
  assert.equal(r.json.data.admin.role, 'super_admin');
  assert.equal('password_hash' in r.json.data.admin, false);
});

it('serves core read endpoints', async () => {
  for (const url of ['/fees/dashboard', '/customers', '/ai/insights', '/attendance/stats', '/expenses/summary', '/staff']) {
    const r = await api('GET', url);
    assert.equal(r.status, 200, `${url} -> ${r.status}`);
    assert.equal(r.json.success, true);
  }
});

it('never exposes the AI key', async () => {
  const r = await api('GET', '/ai/config');
  assert.equal(r.status, 200);
  const text = JSON.stringify(r.json);
  assert.doesNotMatch(text, /api_key_enc|"apiKey"/);
});

it('validates expenses', async () => {
  assert.equal((await api('POST', '/expenses', { body: { category: 'nope', amount: 5, expense_date: '2026-01-01' } })).status, 400);
  assert.equal((await api('POST', '/expenses', { body: { category: 'rent', amount: -5, expense_date: '2026-01-01' } })).status, 400);
});

it('enforces roles and account lockout for a staff user', async () => {
  const created = await api('POST', '/staff', {
    body: { username: staffUser, email: `${staffUser}@example.test`, full_name: 'CI Staff', role: 'staff', password: staffPass },
  });
  assert.equal(created.status, 201);

  const login = await api('POST', '/auth/login', { body: { username: staffUser, password: staffPass }, auth: null });
  assert.equal(login.status, 200);
  const staffToken = login.json.data.token;

  assert.equal((await api('GET', '/expenses/summary', { auth: staffToken })).status, 403, 'staff must not see finance');
  assert.equal((await api('GET', '/staff', { auth: staffToken })).status, 403, 'staff must not manage staff');
  assert.equal((await api('GET', '/admin/audit', { auth: staffToken })).status, 403, 'staff must not read the audit log');
  assert.equal((await api('DELETE', '/customers/999999', { auth: staffToken })).status, 403, 'staff must not delete members');

  for (let i = 0; i < 5; i += 1) {
    await api('POST', '/auth/login', { body: { username: staffUser, password: 'wrong-password' }, auth: null });
  }
  const locked = await api('POST', '/auth/login', { body: { username: staffUser, password: staffPass }, auth: null });
  assert.equal(locked.status, 423, 'account should be locked after repeated failures');

  const list = await api('GET', '/staff');
  const row = list.json.data.find((s) => s.username === staffUser);
  await api('PATCH', `/staff/${row.id}`, { body: { is_active: false } });
});

it('records actions in the audit log without leaking secrets', async () => {
  const r = await api('GET', '/admin/audit?limit=100');
  assert.equal(r.status, 200);
  const actions = r.json.data.map((x) => x.action);
  assert.ok(actions.includes('auth.login'), 'login should be audited');
  assert.ok(actions.includes('staff.create'), 'staff creation should be audited');
  assert.ok(actions.includes('auth.account_locked'), 'lockout should be audited');
  assert.doesNotMatch(JSON.stringify(r.json), new RegExp(staffPass));
});

/* ---------- memberships, classes, leads ---------- */

const dbConfig = () => ({
  host: process.env.DB_HOST || 'localhost', port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', database: process.env.DB_NAME || 'sthenos_gym',
});

it('freezes and resumes a membership, waiving upcoming fees', async () => {
  const db = await mysql.createConnection(dbConfig());
  const code = `CI${Date.now().toString(36)}`.slice(0, 19);
  try {
    const [ins] = await db.query(
      `INSERT INTO customers (customer_code, name, cnic, phone, registration_date, fee_submission_date, monthly_fee, status)
       VALUES (?, 'CI Freeze Member', ?, '0300', CURDATE(), CURDATE(), 3000, 'active')`, [code, `ci-${code}`]);
    const id = ins.insertId;
    // a pending fee due in 3 days should be waived by the freeze; one overdue stays owed
    await db.query("INSERT INTO fee_records (customer_id, fee_month, amount, due_date, status) VALUES (?, DATE_FORMAT(CURDATE(), '%Y-%m-01'), 3000, DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'pending')", [id]);
    await db.query("INSERT INTO fee_records (customer_id, fee_month, amount, due_date, status) VALUES (?, DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 MONTH), 3000, DATE_SUB(CURDATE(), INTERVAL 20 DAY), 'overdue')", [id]);

    assert.equal((await api('POST', `/memberships/${id}/freeze`, { body: { days: 0 } })).status, 400);
    assert.equal((await api('POST', `/memberships/${id}/freeze`, { body: { days: 365 } })).status, 400);
    const frozen = await api('POST', `/memberships/${id}/freeze`, { body: { days: 10, reason: 'ci' } });
    assert.equal(frozen.status, 201);
    assert.equal(frozen.json.data.waivedFees, 1);
    assert.equal((await api('POST', `/memberships/${id}/freeze`, { body: { days: 5 } })).status, 400, 'cannot freeze twice');
    assert.equal((await api('GET', '/memberships/freezes')).json.data.some((f) => f.customer_id === id), true);
    assert.equal((await db.query('SELECT status FROM customers WHERE id = ?', [id]))[0][0].status, 'suspended');

    // sync must not resurrect waived fees
    await api('POST', '/fees/sync');
    const [fees] = await db.query('SELECT status FROM fee_records WHERE customer_id = ? ORDER BY due_date', [id]);
    assert.deepEqual(fees.map((f) => f.status), ['overdue', 'waived']);

    assert.equal((await api('POST', `/memberships/${id}/unfreeze`)).status, 200);
    assert.equal((await api('POST', `/memberships/${id}/unfreeze`)).status, 400);
    assert.equal((await db.query('SELECT status FROM customers WHERE id = ?', [id]))[0][0].status, 'active');
    await api('POST', '/fees/sync');
    const [after] = await db.query("SELECT status FROM fee_records WHERE customer_id = ? AND status = 'waived'", [id]);
    assert.equal(after.length, 1, 'waived fee survives re-sync after resume');
  } finally {
    await db.query("DELETE FROM customers WHERE customer_code = ?", [code]);
    await db.end();
  }
});

it('rejects an invalid plan change', async () => {
  assert.equal((await api('POST', '/memberships/1/change-plan', { body: { package_type_id: 999999 } })).status, 400);
});

it('manages classes and enforces capacity and weekday rules', async () => {
  const today = new Date();
  const weekday = today.getDay();
  const bad = await api('POST', '/classes', { body: { name: 'x', weekday: 9, start_time: '18:00' } });
  assert.equal(bad.status, 400);
  const created = await api('POST', '/classes', { body: { name: `CI Class ${Date.now()}`, trainer: 'Coach', weekday, start_time: '07:00', capacity: 1 } });
  assert.equal(created.status, 201);
  const classId = created.json.data.id;

  const members = (await api('GET', '/customers?status=active')).json.data;
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const first = await api('POST', `/classes/${classId}/book`, { body: { customer_id: members[0].id, session_date: iso } });
  assert.equal(first.status, 201);
  assert.equal((await api('POST', `/classes/${classId}/book`, { body: { customer_id: members[0].id, session_date: iso } })).status, 409, 'duplicate');
  assert.equal((await api('POST', `/classes/${classId}/book`, { body: { customer_id: members[1].id, session_date: iso } })).status, 409, 'full');
  const wrongDay = new Date(today); wrongDay.setDate(wrongDay.getDate() + 1);
  const wd = `${wrongDay.getFullYear()}-${String(wrongDay.getMonth() + 1).padStart(2, '0')}-${String(wrongDay.getDate()).padStart(2, '0')}`;
  assert.equal((await api('POST', `/classes/${classId}/book`, { body: { customer_id: members[1].id, session_date: wd } })).status, 400);

  const sched = await api('GET', '/classes/schedule');
  assert.equal(sched.json.data.sessions.find((s) => s.class_id === classId && s.date === iso).booked, 1);
  await api('PATCH', `/classes/${classId}`, { body: { is_active: false } });
});

it('manages leads with validation', async () => {
  assert.equal((await api('POST', '/leads', { body: { name: '' } })).status, 400);
  const lead = await api('POST', '/leads', { body: { name: 'CI Lead', phone: '0311', source: 'walk-in', follow_up_date: '2026-12-31' } });
  assert.equal(lead.status, 201);
  assert.equal(lead.json.data.follow_up_date, '2026-12-31', 'dates are plain YYYY-MM-DD, not timezone-shifted');
  const id = lead.json.data.id;
  assert.equal((await api('PATCH', `/leads/${id}`, { body: { status: 'nope' } })).status, 400);
  assert.equal((await api('PATCH', `/leads/${id}`, { body: { status: 'contacted' } })).json.data.status, 'contacted');
  assert.equal((await api('DELETE', `/leads/${id}`)).status, 200);
});

/* ---------- payments (Stripe) ---------- */

it('validates Stripe settings and never returns secrets', async () => {
  await api('DELETE', '/payments/config/keys'); // known starting state
  assert.equal((await api('PUT', '/payments/config', { body: { secret_key: 'not-a-key' } })).status, 400);
  assert.equal((await api('PUT', '/payments/config', { body: { webhook_secret: 'bad' } })).status, 400);
  assert.equal((await api('PUT', '/payments/config', { body: { enabled: true } })).status, 400, 'cannot enable without keys');
  const cfg = await api('GET', '/payments/config');
  assert.equal(cfg.status, 200);
  assert.doesNotMatch(JSON.stringify(cfg.json), /secret_key_enc|webhook_secret_enc|sk_(test|live)_/);
});

it('refuses payment links while Stripe is not enabled', async () => {
  assert.equal((await api('POST', '/payments/fees/1/link')).status, 400);
});

it('rejects webhooks with a bad signature', async () => {
  const res = await fetch(`${BASE}/payments/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=00' }, body: '{}' });
  assert.equal(res.status, 400);
});

it('settles a fee from a correctly signed Stripe webhook exactly once', async () => {
  const db = await mysql.createConnection(dbConfig());
  let feeId = null;
  let maxAlertId = 0;
  try {
    const whsec = `whsec_${crypto.randomBytes(16).toString('hex')}`;
    const keySuffix = crypto.randomBytes(12).toString('hex');
    const saved = await api('PUT', '/payments/config', { body: { secret_key: `sk_test_${keySuffix}`, webhook_secret: whsec } });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.data.mode, 'test');
    assert.equal(saved.json.data.hasKey, true);

    const [[fee]] = await db.query("SELECT id, amount FROM fee_records WHERE status IN ('pending','overdue') LIMIT 1");
    assert.ok(fee, 'need an unpaid fee');
    feeId = fee.id;
    const sessionId = `cs_test_${crypto.randomBytes(8).toString('hex')}`;
    await db.query('INSERT INTO payment_links (fee_record_id, session_id, url, amount, currency) VALUES (?, ?, ?, ?, ?)', [fee.id, sessionId, 'https://example.test/pay', fee.amount, 'PKR']);

    const send = async (amountTotal) => {
      const body = JSON.stringify({ id: `evt_${sessionId}`, type: 'checkout.session.completed', data: { object: { id: sessionId, payment_status: 'paid', amount_total: amountTotal, currency: 'pkr', payment_intent: 'pi_test' } } });
      const t = Math.floor(Date.now() / 1000);
      const sig = `t=${t},v1=${crypto.createHmac('sha256', whsec).update(`${t}.${body}`).digest('hex')}`;
      return fetch(`${BASE}/payments/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': sig }, body });
    };

    maxAlertId = (await db.query('SELECT COALESCE(MAX(id), 0) AS m FROM alerts'))[0][0].m;
    const [[pre]] = await db.query("SELECT COUNT(*) AS n FROM alerts WHERE fee_record_id = ? AND alert_type = 'payment_received'", [fee.id]);
    await send(1); // wrong amount: must NOT settle
    assert.equal((await db.query('SELECT status FROM fee_records WHERE id = ?', [fee.id]))[0][0].status === 'paid', false, 'amount mismatch must not mark paid');

    const ok = await send(Math.round(Number(fee.amount) * 100));
    assert.equal(ok.status, 200);
    const [[after]] = await db.query('SELECT status, payment_method FROM fee_records WHERE id = ?', [fee.id]);
    assert.equal(after.status, 'paid');
    assert.equal(after.payment_method, 'card');

    assert.equal((await send(Math.round(Number(fee.amount) * 100))).status, 200, 'replay is harmless');
    const [[alerts]] = await db.query("SELECT COUNT(*) AS n FROM alerts WHERE fee_record_id = ? AND alert_type = 'payment_received'", [fee.id]);
    assert.equal(Number(alerts.n), Number(pre.n) + 1, 'exactly one new receipt alert');

    // restore the fee so repeated runs have data
  } finally {
    if (feeId) {
      await db.query("UPDATE fee_records SET status = 'overdue', paid_date = NULL, paid_amount = NULL, payment_method = 'cash' WHERE id = ?", [feeId]);
      await db.query("DELETE FROM alerts WHERE alert_type = 'payment_received' AND id > ?", [maxAlertId]);
      await db.query("DELETE FROM payment_links WHERE fee_record_id = ?", [feeId]);
    }
    await api('DELETE', '/payments/config/keys');
    await db.end();
  }
});

/* ---------- backup / restore ---------- */

it('restores a backup without changing any data (round trip)', async () => {
  const before = await fetch(`${BASE}/admin/backup`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(before.status, 200);
  const backup = await before.json();
  assert.ok(backup.tables.customers.length >= 1);
  assert.equal(JSON.stringify(backup).includes('password_hash'), false);

  assert.equal((await api('POST', '/admin/restore', { body: { backup, confirm: 'nope' } })).status, 400);
  assert.equal((await api('POST', '/admin/restore', { body: { backup: { app: 'other' }, confirm: 'RESTORE' } })).status, 400);

  const restored = await api('POST', '/admin/restore', { body: { backup, confirm: 'RESTORE' } });
  assert.equal(restored.status, 200, JSON.stringify(restored.json));

  const after = await (await fetch(`${BASE}/admin/backup`, { headers: { authorization: `Bearer ${token}` } })).json();
  for (const name of Object.keys(backup.tables).filter((n) => n !== 'staff')) {
    assert.equal(after.tables[name].length, backup.tables[name].length, `${name} row count`);
  }
  const strip = (rows) => rows.map(({ updated_at, ...r }) => r);
  assert.deepEqual(strip(after.tables.customers), strip(backup.tables.customers), 'customers identical');
  assert.deepEqual(strip(after.tables.fee_records), strip(backup.tables.fee_records), 'fees identical');
});

/* ---------- two-factor login + staff recovery ---------- */

it('enforces TOTP at login and lets an admin unlock / reset 2FA', async () => {
  const totp = require('../utils/totp');
  const user = `ci_2fa_${suffix}`;
  const pass = 'CorrectHorse9';
  const created = await api('POST', '/staff', { body: { username: user, email: `${user}@example.test`, full_name: 'CI 2FA', role: 'staff', password: pass } });
  assert.equal(created.status, 201);
  const login = (extra = {}) => api('POST', '/auth/login', { body: { username: user, password: pass, ...extra }, auth: null });

  const tok = (await login()).json.data.token;
  const setup = await api('POST', '/auth/2fa/setup', { auth: tok });
  assert.equal(setup.status, 200);
  const secret = setup.json.data.secret;
  assert.equal((await api('POST', '/auth/2fa/enable', { auth: tok, body: { code: '000000' } })).status, 400, 'wrong code must not enable');
  assert.equal((await api('POST', '/auth/2fa/enable', { auth: tok, body: { code: totp.generateCode(secret) } })).status, 200);

  const noCode = await login();
  assert.equal(noCode.status, 403);
  assert.equal(noCode.json.code, 'TOTP_REQUIRED');
  assert.equal((await login({ totp: '123456' })).status, 401);
  const ok = await login({ totp: totp.generateCode(secret) });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.data.admin.twoFactorEnabled, true);

  const row = (await api('GET', '/staff')).json.data.find((s) => s.username === user);
  assert.equal(Boolean(row.totp_enabled), true);
  assert.equal((await api('PATCH', `/staff/${row.id}`, { body: { reset_2fa: true } })).status, 200);
  assert.equal((await login()).status, 200, 'login works without a code after the reset');

  // lock via repeated failures, then admin unlock
  for (let i = 0; i < 5; i += 1) await api('POST', '/auth/login', { body: { username: user, password: 'nope-nope-1' }, auth: null });
  assert.equal((await login()).status, 423);
  assert.equal((await api('PATCH', `/staff/${row.id}`, { body: { unlock: true } })).status, 200);
  assert.equal((await login()).status, 200);

  await api('PATCH', `/staff/${row.id}`, { body: { is_active: false } });
});
