const express = require('express');
const rateLimit = require('express-rate-limit');
const c = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('super_admin'));

const backupLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Backup limit reached. Try again later.' } });

router.get('/audit', c.listAudit);
router.get('/backup', backupLimiter, c.backup);
router.post('/restore', rateLimit({ windowMs: 60 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Restore limit reached. Try again later.' } }), c.restore);

module.exports = router;
