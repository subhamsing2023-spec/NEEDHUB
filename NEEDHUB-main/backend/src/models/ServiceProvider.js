const mongoose = require('mongoose');
const Provider = require('./Provider');

module.exports = mongoose.models.ServiceProvider
  || mongoose.model('ServiceProvider', Provider.schema, 'providers');
