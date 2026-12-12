const test = require('node:test');
const assert = require('node:assert/strict');
const { createBox } = require('../utils/secretBox');

test('encrypts and decrypts', () => {
  const box = createBox('unit-test', 'a-test-secret');
  const blob = box.encrypt('sk-super-secret');
  assert.notEqual(blob, 'sk-super-secret');
  assert.equal(box.decrypt(blob), 'sk-super-secret');
});

test('same plaintext produces different ciphertexts (random IV)', () => {
  const box = createBox('unit-test', 'a-test-secret');
  assert.notEqual(box.encrypt('x'), box.encrypt('x'));
});

test('different purpose labels cannot read each other', () => {
  const a = createBox('purpose-a', 'shared-secret');
  const b = createBox('purpose-b', 'shared-secret');
  assert.equal(b.decrypt(a.encrypt('hello')), null);
});

test('tampered or garbage input returns null instead of throwing', () => {
  const box = createBox('unit-test', 'a-test-secret');
  const blob = box.encrypt('hello');
  const tampered = `${blob.slice(0, -4)}AAAA`;
  assert.equal(box.decrypt(tampered), null);
  assert.equal(box.decrypt('not-a-blob'), null);
  assert.equal(box.decrypt(''), null);
});
