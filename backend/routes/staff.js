const express = require('express');
const c = require('../controllers/staffController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('super_admin'));

router.get('/', c.list);
router.post('/', c.create);
router.patch('/:id', c.update);

module.exports = router;
