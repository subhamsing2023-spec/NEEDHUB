const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/bookingController');
const tracking = require('../controllers/trackingController');

router.use(protect);
router.post('/', role('customer'), controller.createBooking);
router.get('/my', controller.myBookings);
router.get('/:id', controller.getBooking);
router.patch('/:id/status', role('provider'), controller.updateStatus);
router.patch('/:id/cancel', role('customer'), controller.cancelBooking);
router.get('/:bookingId/tracking', tracking.getTracking);
router.post('/:bookingId/tracking/start', role('provider'), tracking.startTracking);
router.post('/:bookingId/tracking/stop', role('provider'), tracking.stopTracking);
router.patch('/:bookingId/arrived', role('provider'), tracking.markArrived);
module.exports = router;
