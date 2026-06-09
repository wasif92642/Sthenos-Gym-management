const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');
const pool = require('../config/db');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const [admins] = await pool.execute(
      'SELECT id, username, email, full_name, role, is_active FROM admins WHERE id = ?',
      [decoded.id]
    );

    if (!admins.length || !admins[0].is_active) {
      return res.status(401).json({ success: false, message: 'Invalid or inactive account.' });
    }

    req.admin = admins[0];
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired. Please login again.' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token.' });
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    if (roles.length && !roles.includes(req.admin.role)) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions.' });
    }
    next();
  };
};

module.exports = { authenticate, authorize };
