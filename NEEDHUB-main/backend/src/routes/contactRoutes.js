const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/contactController');

router.post('/', controller.create);
router.get('/admin', protect, role('admin'), controller.list);

module.exports = router;
