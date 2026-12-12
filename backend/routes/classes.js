const express = require('express');
const c = require('../controllers/classController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);
const manage = authorize('super_admin', 'admin');

router.get('/schedule', c.schedule);
router.post('/bookings/:id/cancel', c.setBookingStatus('cancelled'));
router.post('/bookings/:id/attend', c.setBookingStatus('attended'));
router.post('/', manage, c.create);
router.patch('/:id', manage, c.update);
router.get('/:id/bookings', c.listBookings);
router.post('/:id/book', c.book);

module.exports = router;
