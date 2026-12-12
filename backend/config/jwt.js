const jwt = require('jsonwebtoken');

const INSECURE = ['', 'fallback_secret_change_me', 'your_super_secret_jwt_key_change_in_production'];
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_change_me';

if (process.env.NODE_ENV === 'production' && (INSECURE.includes(JWT_SECRET) || JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
}
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

function generateToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

module.exports = { generateToken, verifyToken, JWT_SECRET };
