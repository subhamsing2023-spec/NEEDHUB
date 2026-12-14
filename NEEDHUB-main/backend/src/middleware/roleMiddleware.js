const isProviderRole = require('../utils/isProviderRole');

module.exports = (...roles) => (req, res, next) => {
  const authorized = req.user && roles.some((role) => (
    role === req.user.role || (role === 'provider' && isProviderRole(req.user.role))
  ));
  if (!authorized) {
    return res.status(403).json({ success: false, message: 'You are not authorized for this action' });
  }
  next();
};
