const express = require('express');
const c = require('../controllers/membershipController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('super_admin', 'admin'));

router.get('/freezes', c.listFreezes);
router.post('/:customerId/freeze', c.freeze);
router.post('/:customerId/unfreeze', c.unfreeze);
router.post('/:customerId/change-plan', c.changePlan);

module.exports = router;
