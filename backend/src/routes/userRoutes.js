const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/userController');
const upload = require('../middleware/uploadMiddleware');

router.use(protect);
router.get('/saved-listings', role('customer'), controller.savedListings);
router.post('/saved-listings/:listingId', role('customer'), controller.saveListing);
router.delete('/saved-listings/:listingId', role('customer'), controller.removeSavedListing);
router.get('/profile', controller.profile);
router.put('/profile', controller.updateProfile);
router.post('/profile/image', upload.single('image'), upload.validateImages, controller.uploadProfileImage);
module.exports = router;
