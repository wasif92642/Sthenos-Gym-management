const test = require('node:test');
const assert = require('node:assert/strict');
const { toWhatsAppNumber } = require('../utils/phone');

test('local numbers get the default country code', () => {
  assert.equal(toWhatsAppNumber('0300-1234567', '92'), '923001234567');
  assert.equal(toWhatsAppNumber('0300 1234567', '+92'), '923001234567');
});

test('international numbers are kept', () => {
  assert.equal(toWhatsAppNumber('+971 50 123 4567', '92'), '971501234567');
  assert.equal(toWhatsAppNumber('0044 7700 900123', '92'), '447700900123');
});

test('empty or missing input returns null', () => {
  assert.equal(toWhatsAppNumber('', '92'), null);
  assert.equal(toWhatsAppNumber(null, '92'), null);
  assert.equal(toWhatsAppNumber('abc', '92'), null);
});
