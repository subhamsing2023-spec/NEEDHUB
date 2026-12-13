const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { success } = require('../utils/apiResponse');

exports.list = async (req, res) => {
  const [items, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user._id }).sort('-createdAt').limit(50).lean(),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);
  return success(res, { items, unreadCount });
};

exports.markRead = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid notification ID' });
  }
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: { isRead: true, readAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!notification) return res.status(404).json({ success: false, message: 'Notification not found' });
  return success(res, notification);
};

exports.markAllRead = async (req, res) => {
  const readAt = new Date();
  const result = await Notification.updateMany(
    { userId: req.user._id, isRead: false },
    { $set: { isRead: true, readAt } },
  );
  return success(res, { updated: result.modifiedCount, readAt }, 'Notifications marked as read');
};
