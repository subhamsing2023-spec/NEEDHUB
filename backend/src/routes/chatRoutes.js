const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/chatController');

router.use(protect, role('customer', 'provider'));
router.get('/conversations', controller.listConversations);
router.get('/:bookingId/messages', controller.listMessages);
router.post('/:bookingId/read', controller.markMessagesRead);

module.exports = router;
