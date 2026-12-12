const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const audit = require('../services/audit');
const { auditMutations } = require('../middleware/audit');

function run({ method, url, status = 200, admin = { id: 1, username: 'root' } }) {
  const calls = [];
  const original = audit.record;
  audit.record = async (entry) => { calls.push(entry); };
  const req = { method, originalUrl: url, admin, ip: '10.0.0.1' };
  const res = Object.assign(new EventEmitter(), { statusCode: status });
  auditMutations(req, res, () => {});
  res.emit('finish');
  audit.record = original;
  return calls;
}

test('records successful mutations with entity, id and action', () => {
  const [entry] = run({ method: 'PATCH', url: '/api/customers/42/status?x=1' });
  assert.equal(entry.action, 'customers.status');
  assert.equal(entry.entity, 'customers');
  assert.equal(entry.entityId, '42');
  assert.equal(entry.path, '/api/customers/42/status');
});

test('maps verbs to create / update / delete', () => {
  assert.equal(run({ method: 'POST', url: '/api/expenses' })[0].action, 'expenses.create');
  assert.equal(run({ method: 'PUT', url: '/api/ai/config' })[0].action, 'ai.config');
  assert.equal(run({ method: 'DELETE', url: '/api/customers/9' })[0].action, 'customers.delete');
});

test('ignores reads, failures, anonymous calls and noisy endpoints', () => {
  assert.equal(run({ method: 'GET', url: '/api/customers' }).length, 0);
  assert.equal(run({ method: 'POST', url: '/api/expenses', status: 400 }).length, 0);
  assert.equal(run({ method: 'POST', url: '/api/expenses', admin: null }).length, 0);
  assert.equal(run({ method: 'POST', url: '/api/ai/chat' }).length, 0);
  assert.equal(run({ method: 'POST', url: '/api/attendance/check-in' }).length, 0);
});

test('never stores request bodies', () => {
  const [entry] = run({ method: 'POST', url: '/api/staff' });
  assert.equal('body' in entry, false);
  assert.equal(entry.details, undefined);
});
