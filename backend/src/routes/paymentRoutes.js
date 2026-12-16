const express = require('express');
const router  = express.Router();
const auth    = require('../middleware/authMiddleware');
const role    = require('../middleware/roleMiddleware');
const ctrl    = require('../controllers/paymentController');

// All payment routes require authentication
router.use(auth);

// Customer routes
router.post('/create-order',         role('customer'), ctrl.createOrder);
router.post('/verify',               role('customer'), ctrl.verifyPayment);
router.post('/cash',                 role('customer'), ctrl.cashPayment);
router.post('/fail',                 role('customer'), ctrl.recordFailure);
router.get('/my',                    role('customer'), ctrl.myPayments);
router.get('/booking/:bookingId',    role('customer'), ctrl.getByBooking);

// Detail — customer can view own; admin can view any
router.get('/:id', ctrl.getPayment);

module.exports = router;
