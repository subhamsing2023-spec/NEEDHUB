const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/bookingController');

router.use(protect);
router.post('/', role('customer'), controller.createBooking);
router.get('/my', controller.myBookings);
router.get('/:id', controller.getBooking);
router.patch('/:id/status', role('provider'), controller.updateStatus);
router.patch('/:id/cancel', role('customer'), controller.cancelBooking);
module.exports = router;
