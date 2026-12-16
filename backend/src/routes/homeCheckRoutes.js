const express = require('express');
const router = express.Router();
const { homeCheckUpload, validateHomeCheckFile } = require('../middleware/homeCheckUpload');
const { analyse } = require('../controllers/homeCheckController');

// POST /api/home-check/analyse
// Optional auth — works for logged-in and guest users alike so the page is usable
// without login (useful for marketing / SEO). Wrap with auth middleware if you
// want to restrict it to signed-in customers.
router.post(
  '/analyse',
  homeCheckUpload.single('file'),
  validateHomeCheckFile,
  analyse,
);

module.exports = router;
