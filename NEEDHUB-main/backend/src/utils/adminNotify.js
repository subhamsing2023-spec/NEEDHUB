const Notification = require('../models/Notification');
const User = require('../models/User');

/**
 * Save a notification for every admin user and emit it to the 'admin' socket room.
 * @param {object} app   Express app (for `app.get('io')`)
 * @param {object} opts  { eventKey, type, title, message, paymentId?, bookingId? }
 */
async function notifyAdmins(app, opts) {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
  const docs = [];
  for (const admin of admins) {
    try {
      const doc = await Notification.create({
        userId:    admin._id,
        bookingId: opts.bookingId || null,
        paymentId: opts.paymentId || null,
        eventKey:  `${opts.eventKey}:admin:${admin._id}`,
        type:      opts.type,
        title:     opts.title,
        message:   opts.message,
      });
      docs.push(doc);
    } catch (err) {
      if (err.code !== 11000) console.error('[adminNotify] Failed to save notification:', err.message);
    }
  }
  const io = app?.get('io');
  if (io && docs.length) {
    io.to('admin').emit('admin:notification', {
      type:    opts.type,
      title:   opts.title,
      message: opts.message,
    });
  }
  return docs;
}

module.exports = { notifyAdmins };
