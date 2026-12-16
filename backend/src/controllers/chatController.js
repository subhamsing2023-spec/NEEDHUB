const Message = require('../models/Message');
const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const { success } = require('../utils/apiResponse');
const {
  getBookingParticipant,
  chatVisibleStatuses,
} = require('../utils/bookingAccess');

exports.listConversations = async (req, res) => {
  const isCustomer = req.user.role === 'customer';
  let filter;
  if (isCustomer) {
    filter = { customerId: req.user._id };
  } else {
    const provider = await Provider.findOne({ userId: req.user._id }).select('_id');
    if (!provider) return success(res, []);
    filter = { providerId: provider._id };
  }
  const bookings = await Booking.find({
    ...filter,
    status: { $in: chatVisibleStatuses },
  })
    .populate('customerId', 'name profileImage')
    .populate({ path: 'providerId', select: 'userId', populate: { path: 'userId', select: 'name profileImage' } })
    .populate('serviceId', 'title')
    .sort({ updatedAt: -1 });

  const conversations = await Promise.all(bookings.map(async (booking) => {
    const lastMessage = await Message.findOne({ bookingId: booking._id }).sort({ createdAt: -1 }).lean();
    const unreadCount = await Message.countDocuments({
      bookingId: booking._id,
      receiverId: req.user._id,
      readAt: null,
    });
    const other = isCustomer ? booking.providerId?.userId : booking.customerId;
    return {
      bookingId: booking._id,
      bookingStatus: booking.status,
      serviceName: booking.serviceId?.title || 'Service booking',
      otherParticipant: other ? { id: other._id, name: other.name, profileImage: other.profileImage || '' } : null,
      lastMessage,
      unreadCount,
    };
  }));
  return success(res, conversations);
};

exports.listMessages = async (req, res) => {
  const { booking, role } = await getBookingParticipant(req.params.bookingId, req.user._id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (!role) return res.status(403).json({ success: false, message: 'Not authorized for this conversation' });
  if (!chatVisibleStatuses.includes(booking.status)) {
    return res.status(403).json({ success: false, message: 'Messaging is available after the booking is confirmed' });
  }

  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const query = { bookingId: booking._id };
  if (req.query.before) {
    const before = new Date(req.query.before);
    if (Number.isNaN(before.getTime())) return res.status(400).json({ success: false, message: 'Invalid message cursor' });
    query.createdAt = { $lt: before };
  }
  const messages = await Message.find(query).sort({ createdAt: -1 }).limit(limit).lean();
  return success(res, messages.reverse());
};

exports.markMessagesRead = async (req, res) => {
  const { booking, role } = await getBookingParticipant(req.params.bookingId, req.user._id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (!role || !chatVisibleStatuses.includes(booking.status)) {
    return res.status(403).json({ success: false, message: 'Not authorized for this conversation' });
  }
  const readAt = new Date();
  const result = await Message.updateMany(
    { bookingId: booking._id, receiverId: req.user._id, senderId: { $ne: req.user._id }, readAt: null },
    { $set: { readAt } },
  );
  const io = req.app.get('io');
  if (io && result.modifiedCount) {
    io.to(`booking:${booking._id}`).emit('messages:read', {
      bookingId: String(booking._id),
      readerId: String(req.user._id),
      readAt,
    });
  }
  return success(res, { readAt, count: result.modifiedCount });
};
