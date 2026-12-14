const LocationSession = require('../models/LocationSession');
const { success } = require('../utils/apiResponse');
const { getBookingParticipant, canStartTrackingStatuses, activeTrackingStatuses } = require('../utils/bookingAccess');
const { recordBookingStatus } = require('../utils/bookingLifecycle');
const { notifyBookingStatus } = require('../utils/bookingNotifications');

exports.getTracking = async (req, res) => {
  const { booking, role } = await getBookingParticipant(req.params.bookingId, req.user._id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (!role) return res.status(403).json({ success: false, message: 'Not authorized to track this booking' });
  const session = activeTrackingStatuses.includes(booking.status)
    ? await LocationSession.findOne({ bookingId: booking._id })
      .select('sharing startedAt stoppedAt latestLocation updatedAt')
      .lean()
    : null;
  return success(res, {
    bookingId: booking._id,
    bookingStatus: booking.status,
    location: session?.sharing ? session.latestLocation : null,
    sharing: Boolean(session?.sharing),
    startedAt: session?.startedAt || null,
    stoppedAt: session?.stoppedAt || null,
    updatedAt: session?.latestLocation?.updatedAt || null,
    arrivedAt: booking.arrivedAt || null,
    role,
  });
};

exports.startTracking = async (req, res) => {
  const { booking, role, provider } = await getBookingParticipant(req.params.bookingId, req.user._id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (role !== 'provider' || !provider) return res.status(403).json({ success: false, message: 'Only the assigned provider can share location' });
  if (!canStartTrackingStatuses.includes(booking.status)) {
    return res.status(400).json({ success: false, message: 'The provider must be on the way, have arrived, or have started the service before sharing location' });
  }

  const now = new Date();
  const session = await LocationSession.findOneAndUpdate(
    { bookingId: booking._id },
    {
      $set: {
        customerId: booking.customerId,
        providerId: provider._id,
        sharing: true,
        startedAt: now,
        stoppedAt: null,
        updatedAt: now,
      },
    },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  ).select('sharing startedAt latestLocation updatedAt');
  return success(res, session, 'Location sharing enabled');
};

exports.stopTracking = async (req, res) => {
  const { booking, role } = await getBookingParticipant(req.params.bookingId, req.user._id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (role !== 'provider') return res.status(403).json({ success: false, message: 'Only the assigned provider can stop location sharing' });
  const stoppedAt = new Date();
  const session = await LocationSession.findOneAndUpdate(
    { bookingId: booking._id, sharing: true },
    { $set: { sharing: false, stoppedAt } },
    { returnDocument: 'after' },
  ).select('sharing stoppedAt latestLocation');
  const io = req.app.get('io');
  if (io) io.to(`booking:${booking._id}`).emit('tracking:stopped', { bookingId: String(booking._id), stoppedAt });
  return success(res, { sharing: false, stoppedAt, lastLocation: session?.latestLocation || null }, 'Location sharing stopped');
};

exports.markArrived = async (req, res) => {
  const { booking, role } = await getBookingParticipant(req.params.bookingId, req.user._id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (role !== 'provider') return res.status(403).json({ success: false, message: 'Only the assigned provider can mark arrival' });
  if (!['Provider On The Way', 'In Progress', 'Arrived'].includes(booking.status)) {
    return res.status(400).json({ success: false, message: 'Arrival can only be marked while the provider is on the way' });
  }
  const statusChanged = booking.status === 'Provider On The Way';
  if (statusChanged) {
    recordBookingStatus(booking, 'Arrived', req.user._id);
  }
  if (!booking.arrivedAt) booking.arrivedAt = new Date();
  await booking.save();
  const io = req.app.get('io');
  if (io) {
    if (statusChanged) {
      io.to(`booking:${booking._id}`).emit('booking:status', {
        bookingId: String(booking._id),
        status: booking.status,
        statusHistory: booking.statusHistory,
        arrivedAt: booking.arrivedAt,
      });
    }
    io.to(`booking:${booking._id}`).emit('booking:arrival', {
      bookingId: String(booking._id),
      arrivedAt: booking.arrivedAt,
    });
  }
  if (statusChanged) {
    await notifyBookingStatus(req.app, booking, booking.customerId, 'provider');
  }
  return success(res, { status: booking.status, arrivedAt: booking.arrivedAt }, 'Arrival marked');
};

exports.stopForTerminalBooking = async (bookingId) => {
  await LocationSession.deleteOne({ bookingId });
};

exports.updateLocation = async (socket, payload) => {
  const { bookingId, latitude, longitude, accuracy } = payload || {};
  const { booking, role, provider } = await getBookingParticipant(bookingId, socket.data.user._id);
  if (!booking || role !== 'provider' || !provider) throw new Error('Not authorized to share location for this booking');
  if (!['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'].includes(booking.status)) {
    throw new Error('Location sharing is only available while a provider is travelling to or serving the customer');
  }
  if (![latitude, longitude, accuracy].every(Number.isFinite)
    || latitude < -90 || latitude > 90
    || longitude < -180 || longitude > 180
    || accuracy < 0 || accuracy > 1000) {
    throw new Error('Location coordinates are invalid');
  }
  const session = await LocationSession.findOneAndUpdate(
    { bookingId: booking._id, providerId: provider._id, sharing: true },
    {
      $set: {
        latestLocation: { latitude, longitude, accuracy, updatedAt: new Date() },
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after', runValidators: true },
  ).select('latestLocation');
  if (!session) throw new Error('Location sharing is not active for this booking');
  return { bookingId: String(booking._id), location: session.latestLocation };
};
