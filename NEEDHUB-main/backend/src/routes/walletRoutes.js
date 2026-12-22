const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const role = require('../middleware/roleMiddleware');
const { getMyWallet } = require('../controllers/walletController');

router.get('/my', auth, role('customer'), getMyWallet);

module.exports = router;
