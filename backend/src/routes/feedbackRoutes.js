const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/feedbackController');

router.get('/', controller.published);
router.post('/', protect, controller.create);
router.get('/admin/pending', protect, role('admin'), controller.pending);
router.patch('/admin/:id/status', protect, role('admin'), controller.updateStatus);

module.exports = router;
