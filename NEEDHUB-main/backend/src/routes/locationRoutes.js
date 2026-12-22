const router = require('express').Router();
const { districts, cities } = require('../data/odishaLocations');
const { success } = require('../utils/apiResponse');

router.get('/odisha', (req, res) => success(res, { state: 'Odisha', districts, cities }));

module.exports = router;
