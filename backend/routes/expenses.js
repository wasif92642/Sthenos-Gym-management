const express = require('express');
const c = require('../controllers/expenseController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('super_admin', 'admin'));

router.get('/', c.list);
router.get('/summary', c.summary);
router.post('/', c.create);
router.delete('/:id', c.remove);

module.exports = router;
