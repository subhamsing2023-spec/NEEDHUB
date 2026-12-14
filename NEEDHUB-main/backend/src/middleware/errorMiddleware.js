const mongoose = require('mongoose');

module.exports = (err, req, res, next) => {
  console.error(err);
  if (err.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: Object.values(err.errors)[0]?.message || 'Validation failed' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ success: false, message: 'This record already exists' });
  }
  if (
    mongoose.connection.readyState !== 1
    && typeof err.name === 'string'
    && (err.name.startsWith('Mongo') || err.name.startsWith('Mongoose'))
  ) {
    return res.status(503).json({ success: false, message: 'Database connection problem' });
  }
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: status >= 500 ? 'Something went wrong' : err.message,
  });
};
