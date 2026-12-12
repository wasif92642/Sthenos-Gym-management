const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

router.post(
  '/login',
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validate,
  authController.login
);

router.get('/profile', authenticate, authController.getProfile);
router.post('/change-password', authenticate, authController.changePassword);
router.post('/2fa/setup', authenticate, authController.twoFactorSetup);
router.post('/2fa/enable', authenticate, authController.twoFactorEnable);
router.post('/2fa/disable', authenticate, authController.twoFactorDisable);

module.exports = router;
