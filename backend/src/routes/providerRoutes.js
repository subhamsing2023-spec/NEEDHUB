const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/providerController');
const upload = require('../middleware/uploadMiddleware');

router.post('/profile', protect, role('provider'), controller.upsertProfile);
router.put('/profile', protect, role('provider'), controller.upsertProfile);
router.post('/verification', protect, role('provider'), controller.submitVerification);
router.post('/verification/documents', protect, role('provider'), upload.array('documents', 5), upload.validateDocuments, controller.uploadVerificationDocuments);
router.post('/portfolio/images', protect, role('provider'), upload.array('images', 5), upload.validateImages, controller.uploadPortfolioImages);
router.get('/me/profile', protect, role('provider'), controller.getProfile);
router.get('/', controller.listProviders);
router.get('/:id', controller.getProvider);
module.exports = router;
