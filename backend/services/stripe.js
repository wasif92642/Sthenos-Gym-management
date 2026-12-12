/**
 * Minimal Stripe client (Checkout Sessions + webhook signature check) over fetch.
 * Card data never touches this server: customers pay on Stripe's hosted page.
 */
const crypto = require('crypto');

const API = 'https://api.stripe.com/v1';
const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
const THREE_DECIMAL = new Set(['BHD', 'JOD', 'KWD', 'OMR', 'TND']);

function toMinorUnits(amount, currency) {
  const c = String(currency).toUpperCase();
  const n = Number(amount);
  if (ZERO_DECIMAL.has(c)) return Math.round(n);
  if (THREE_DECIMAL.has(c)) return Math.round(n * 100) * 10; // Stripe requires the last digit to be 0
  return Math.round(n * 100);
}

/** Flatten nested objects/arrays into Stripe's form encoding: a[b][0][c]=v */
function encodeForm(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => (typeof item === 'object' ? encodeForm(item, `${key}[${i}]`, out) : out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(item)}`)));
    else if (typeof v === 'object') encodeForm(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return out;
}

async function call(secretKey, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: body ? encodeForm(body).join('&') : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(json.error?.message || `Stripe error (${res.status})`);
    e.status = res.status;
    throw e;
  }
  return json;
}

const checkBalance = (secretKey) => call(secretKey, 'GET', '/balance');

function createCheckoutSession(secretKey, { amount, currency, productName, description, feeRecordId, successUrl, cancelUrl, customerEmail }) {
  return call(secretKey, 'POST', '/checkout/sessions', {
    mode: 'payment',
    success_url: successUrl,
    cancel_url: cancelUrl,
    customer_email: customerEmail || undefined,
    client_reference_id: String(feeRecordId),
    expires_at: Math.floor(Date.now() / 1000) + 23 * 3600,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: String(currency).toLowerCase(),
        unit_amount: toMinorUnits(amount, currency),
        product_data: { name: productName, description: description || undefined },
      },
    }],
    metadata: { fee_record_id: String(feeRecordId) },
  });
}

/**
 * Verifies a Stripe-Signature header (t=timestamp,v1=hmac...) against the RAW request body.
 * Rejects stale timestamps to prevent replay.
 */
function verifySignature(rawBody, header, secret, { toleranceSec = 300, now = Date.now() } = {}) {
  if (!header || !secret) return false;
  const parts = String(header).split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || !/^\d+$/.test(t)) return false;
  if (Math.abs(now / 1000 - Number(t)) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const expBuf = Buffer.from(expected);
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(expBuf, Buffer.from(s)));
}

module.exports = { toMinorUnits, encodeForm, checkBalance, createCheckoutSession, verifySignature };
