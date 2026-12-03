const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const controller = require('../controllers/listingController');

router.get('/categories', controller.categories);
router.get('/', controller.listListings);
router.get('/mine', protect, controller.myListings);
router.get('/:id', controller.getListing);
router.post('/', protect, controller.createListing);
router.put('/:id', protect, controller.updateListing);
router.delete('/:id', protect, controller.deleteListing);

module.exports = router;
