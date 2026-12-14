const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const upload = require('../middleware/uploadMiddleware');
const controller = require('../controllers/serviceController');

router.get('/', controller.listServices);
router.get('/mine', protect, role('provider'), controller.myServices);
router.post('/', protect, role('provider'), upload.array('images', 5), upload.validateImages, controller.createService);
router.put('/:id', protect, role('provider'), upload.array('images', 5), upload.validateImages, controller.updateService);
router.delete('/:id', protect, role('provider'), controller.deleteService);
router.get('/:id', controller.getService);
module.exports = router;
