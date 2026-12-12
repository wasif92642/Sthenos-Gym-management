const express = require('express');
const rateLimit = require('express-rate-limit');
const aiController = require('../controllers/aiController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// Protect paid AI endpoints from runaway usage.
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AI_RATE_LIMIT_MAX, 10) || 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'AI request limit reached. Please wait a few minutes.' },
});

const manage = authorize('super_admin', 'admin');

router.get('/status', aiController.status);
router.get('/insights', aiController.insights);
router.post('/chat', aiLimiter, aiController.chat);
router.post('/reminder', aiLimiter, aiController.reminder);
router.post('/reminders/bulk', aiController.bulkReminders);
router.post('/workout-plan', aiLimiter, aiController.workoutPlan);

// Connection / key management (never returns the key itself)
router.get('/config', manage, aiController.getConfig);
router.put('/config', manage, aiController.saveConfig);
router.delete('/config/key', manage, aiController.removeKey);
router.post('/config/test', manage, aiLimiter, aiController.testConnection);

// Summaries, notifications and automation
router.get('/summaries', aiController.listSummaries);
router.post('/summaries', manage, aiLimiter, aiController.createSummary);
router.get('/notifications', aiController.listNotifications);
router.post('/notifications/read-all', aiController.markAllNotificationsRead);
router.patch('/notifications/:id/read', aiController.markNotificationRead);
router.post('/automation/run', manage, aiController.runAutomation);

module.exports = router;
