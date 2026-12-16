const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/reviewController');

router.post('/', protect, role('customer'), controller.createReview);
router.get('/my', protect, role('customer'), controller.myReviews);
router.get('/provider/:id', controller.providerReviews);
module.exports = router;
