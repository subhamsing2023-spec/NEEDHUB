const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/complaintController');

router.use(protect);
router.post('/', role('customer'), controller.create);
router.get('/my', role('customer'), controller.myComplaints);
router.get('/admin/all', role('admin'), controller.adminList);
router.patch('/admin/:id', role('admin'), controller.updateStatus);
module.exports = router;
