const express = require('express');
const c = require('../controllers/attendanceController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', c.list);
router.get('/stats', c.stats);
router.post('/check-in', c.checkIn);
router.post('/:id/check-out', c.checkOut);

module.exports = router;
