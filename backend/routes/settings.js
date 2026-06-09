const express = require('express');
const settingsController = require('../controllers/settingsController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/custom-fields', settingsController.getCustomFields);
router.get('/custom-fields/all', authorize('super_admin', 'admin'), settingsController.getAllCustomFields);
router.post('/custom-fields', authorize('super_admin', 'admin'), settingsController.createCustomField);
router.put('/custom-fields/:id', authorize('super_admin', 'admin'), settingsController.updateCustomField);
router.delete('/custom-fields/:id', authorize('super_admin', 'admin'), settingsController.deleteCustomField);

router.get('/packages', settingsController.getPackages);
router.get('/packages/all', authorize('super_admin', 'admin'), settingsController.getAllPackages);
router.post('/packages', authorize('super_admin', 'admin'), settingsController.createPackage);
router.put('/packages/:id', authorize('super_admin', 'admin'), settingsController.updatePackage);
router.delete('/packages/:id', authorize('super_admin', 'admin'), settingsController.deletePackage);

module.exports = router;
