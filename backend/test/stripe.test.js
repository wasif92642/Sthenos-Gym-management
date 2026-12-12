const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const stripe = require('../services/stripe');

const SECRET = 'whsec_testsecret0123456789';
const sign = (body, t, secret = SECRET) => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

test('accepts a correctly signed payload', () => {
  const now = 1_800_000_000_000;
  const body = '{"id":"evt_1"}';
  assert.equal(stripe.verifySignature(body, sign(body, now / 1000), SECRET, { now }), true);
});

test('rejects tampered body, wrong secret, stale timestamp and malformed headers', () => {
  const now = 1_800_000_000_000;
  const t = now / 1000;
  const body = '{"amount":1000}';
  assert.equal(stripe.verifySignature('{"amount":1}', sign(body, t), SECRET, { now }), false);
  assert.equal(stripe.verifySignature(body, sign(body, t, 'whsec_other0123456789abc'), SECRET, { now }), false);
  assert.equal(stripe.verifySignature(body, sign(body, t - 3600), SECRET, { now }), false);
  for (const bad of [undefined, '', 'garbage', 't=abc,v1=00', `t=${t}`]) {
    assert.equal(stripe.verifySignature(body, bad, SECRET, { now }), false);
  }
  assert.equal(stripe.verifySignature(body, sign(body, t), '', { now }), false);
});

test('accepts any matching v1 when several are present (secret rotation)', () => {
  const now = 1_800_000_000_000;
  const t = now / 1000;
  const body = '{}';
  const good = sign(body, t).split(',v1=')[1];
  assert.equal(stripe.verifySignature(body, `t=${t},v1=${'0'.repeat(64)},v1=${good}`, SECRET, { now }), true);
});

test('converts to minor units per currency', () => {
  assert.equal(stripe.toMinorUnits(3000, 'PKR'), 300000);
  assert.equal(stripe.toMinorUnits(19.99, 'usd'), 1999);
  assert.equal(stripe.toMinorUnits(1500, 'JPY'), 1500);
  assert.equal(stripe.toMinorUnits(1.5, 'KWD'), 1500);
});

test('encodes nested params the way Stripe expects', () => {
  const body = stripe.encodeForm({ mode: 'payment', line_items: [{ quantity: 1, price_data: { currency: 'pkr' } }], metadata: { fee_record_id: '7' }, skip: undefined }).join('&');
  assert.match(body, /mode=payment/);
  assert.match(body, /line_items%5B0%5D%5Bquantity%5D=1/);
  assert.match(body, /line_items%5B0%5D%5Bprice_data%5D%5Bcurrency%5D=pkr/);
  assert.match(body, /metadata%5Bfee_record_id%5D=7/);
  assert.doesNotMatch(body, /skip/);
});
