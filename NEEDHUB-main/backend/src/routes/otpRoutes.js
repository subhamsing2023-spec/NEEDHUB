const express = require('express');
const router  = express.Router();
const rateLimit = require('express-rate-limit');
const { sendOtp, verifyOtp, otpStatus } = require('../controllers/otpController');

// Strict rate-limit: 5 OTP send requests per 15 min per IP
const sendLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: { success: false, message: 'Too many OTP requests. Please wait 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/send',   sendLimit, sendOtp);
router.post('/verify', verifyOtp);
router.get('/status',  otpStatus);

module.exports = router;
