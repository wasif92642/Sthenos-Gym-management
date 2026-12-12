/**
 * Authenticated encryption (AES-256-GCM) for secrets stored in the database
 * (AI provider keys, 2FA secrets). The key is derived from JWT_SECRET plus a
 * per-purpose label, so a leaked blob from one feature can't be reused by another.
 *
 * NOTE: rotating JWT_SECRET makes existing encrypted values undecryptable
 * (users must re-enter the AI key / re-enrol 2FA).
 */
const crypto = require('crypto');
const { JWT_SECRET } = require('../config/jwt');

function createBox(label, secret = JWT_SECRET) {
  const key = crypto.createHash('sha256').update(`${label}:${secret}`).digest();

  return {
    encrypt(plain) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
      return [iv, cipher.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
    },
    decrypt(blob) {
      try {
        const [iv, tag, enc] = String(blob).split('.').map((p) => Buffer.from(p, 'base64'));
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}

module.exports = { createBox };
