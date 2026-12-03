const router = require('express').Router();
const auth = require('../controllers/authController');
const protect = require('../middleware/authMiddleware');

router.post('/register', auth.register);
router.post('/provider/register', auth.registerProvider);
router.post('/:role/login', auth.login);
router.post('/login', auth.login);
router.post('/oauth/:provider', auth.oauth);
router.get('/me', protect, auth.me);
router.post('/logout', auth.logout);
router.post('/forgot-password', auth.forgotPassword);
router.post('/reset-password', auth.resetPassword);
module.exports = router;
