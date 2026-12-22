const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const controller = require('../controllers/adminController');

router.use(protect, role('admin'));
router.get('/dashboard', controller.dashboard);
router.get('/users', controller.users);
router.get('/providers/pending', controller.pendingProviders);
router.get('/providers/:id/documents', controller.providerVerificationDocuments);
router.patch('/providers/:id/verify', controller.verifyProvider);
router.patch('/providers/:id/reject', controller.rejectProvider);
router.get('/bookings', controller.bookings);
router.get('/reviews', controller.reviews);
router.patch('/users/:id/status', controller.setUserStatus);
// Payment management
router.get('/payments',      controller.payments);
router.get('/payments/:id',  controller.getPayment);
// Complaints
router.get('/complaints',         controller.complaints);
router.patch('/complaints/:id',   controller.updateComplaint);
// Analytics
router.get('/analytics', controller.analytics);
module.exports = router;
