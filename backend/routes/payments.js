const express = require('express');
const c = require('../controllers/paymentController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
const manage = authorize('super_admin', 'admin');

router.get('/status', authenticate, c.status);
router.get('/config', authenticate, manage, c.getConfig);
router.put('/config', authenticate, manage, c.saveConfig);
router.delete('/config/keys', authenticate, manage, c.removeKeys);
router.post('/config/test', authenticate, manage, c.testConnection);
router.post('/fees/:id/link', authenticate, c.createLink);

module.exports = router;
