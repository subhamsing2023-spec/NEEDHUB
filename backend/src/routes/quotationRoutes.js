const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/quotationController');

router.use(protect);
router.post('/', role('provider'), controller.createQuotation);
router.get('/my', controller.myQuotations);
router.patch('/:id/respond', role('customer'), controller.respond);
module.exports = router;
