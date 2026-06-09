const express = require('express');
const feeController = require('../controllers/feeController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/dashboard', feeController.getDashboardStats);
router.get('/records', feeController.getFeeRecords);
router.get('/pending', feeController.getPendingFees);
router.get('/due-alerts', feeController.getDueAlerts);
router.post('/sync', feeController.syncFees);
router.get('/alerts', feeController.getAlerts);
router.patch('/alerts/:id/read', feeController.markAlertRead);
router.post('/:id/pay', feeController.markFeePaid);
router.post('/:id/reprint', feeController.reprintInvoice);

module.exports = router;
