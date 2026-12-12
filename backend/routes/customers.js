const express = require('express');
const { body } = require('express-validator');
const customerController = require('../controllers/customerController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { photoUpload } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);

router.get('/', customerController.getCustomers);
router.get('/:id', customerController.getCustomerById);

router.post(
  '/',
  photoUpload.single('photo'),
  [
    body('name').notEmpty().trim().withMessage('Name is required'),
    body('cnic').notEmpty().withMessage('CNIC is required'),
    body('phone').notEmpty().withMessage('Phone is required'),
    body('registration_date').notEmpty().withMessage('Registration date is required'),
    body('fee_submission_date').notEmpty().withMessage('Fee submission date is required'),
    body('monthly_fee').isNumeric().withMessage('Monthly fee must be a number'),
  ],
  validate,
  customerController.createCustomer
);

router.put('/:id', photoUpload.single('photo'), customerController.updateCustomer);
router.patch('/:id/status', customerController.updateCustomerStatus);
router.delete('/:id', authorize('super_admin', 'admin'), customerController.deleteCustomer);

module.exports = router;
