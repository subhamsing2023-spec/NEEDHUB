const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const upload = require('../middleware/uploadMiddleware');
const controller = require('../controllers/customerController');

router.use(protect, role('customer'));
router.get('/me', controller.getProfile);
router.put('/me', controller.updateProfile);
router.post('/me/photo', upload.single('image'), upload.validateImages, controller.uploadProfilePhoto);

module.exports = router;
