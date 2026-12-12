const test = require('node:test');
const assert = require('node:assert/strict');
const totp = require('../utils/totp');

// RFC 6238 appendix B: SHA-1 secret "12345678901234567890"
const RFC_SECRET = totp.base32Encode(Buffer.from('12345678901234567890'));

test('matches RFC 6238 test vectors (8 digits)', () => {
  const vectors = [[59, '94287082'], [1111111109, '07081804'], [1234567890, '89005924'], [2000000000, '69279037']];
  for (const [seconds, expected] of vectors) {
    assert.equal(totp.hotp(RFC_SECRET, Math.floor(seconds / 30), 8), expected);
  }
});

test('base32 round-trips', () => {
  const buf = Buffer.from('gym-secret-bytes');
  assert.deepEqual(totp.base32Decode(totp.base32Encode(buf)), buf);
});

test('verifyCode accepts the current and adjacent windows only', () => {
  const secret = totp.generateSecret();
  const now = 1_700_000_000_000;
  assert.equal(totp.verifyCode(secret, totp.generateCode(secret, now), now), true);
  assert.equal(totp.verifyCode(secret, totp.generateCode(secret, now - 30_000), now), true);
  assert.equal(totp.verifyCode(secret, totp.generateCode(secret, now - 120_000), now), false);
});

test('verifyCode rejects malformed input', () => {
  const secret = totp.generateSecret();
  for (const bad of ['', '12345', '1234567', 'abcdef', null, undefined]) {
    assert.equal(totp.verifyCode(secret, bad), false);
  }
});

test('otpauth URI carries issuer and secret', () => {
  const uri = totp.otpauthUri({ secret: 'ABC234', account: 'admin', issuer: 'STHENOS GYM' });
  assert.match(uri, /^otpauth:\/\/totp\//);
  assert.match(uri, /secret=ABC234/);
  assert.match(uri, /issuer=STHENOS%20GYM/);
});
