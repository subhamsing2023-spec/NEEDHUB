const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const { getMyReferral, validateCode } = require('../controllers/referralController');

// Public route — validate a code before registration
router.get('/validate/:code', validateCode);

// Protected — customer only
router.get('/my', auth, role('customer'), getMyReferral);

module.exports = router;
