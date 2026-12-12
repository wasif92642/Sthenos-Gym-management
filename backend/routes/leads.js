const express = require('express');
const c = require('../controllers/leadController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', c.list);
router.post('/', c.create);
router.patch('/:id', c.update);
router.delete('/:id', authorize('super_admin', 'admin'), c.remove);

module.exports = router;
