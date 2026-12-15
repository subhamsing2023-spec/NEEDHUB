const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const Service = require('../models/Service');
const Quotation = require('../models/Quotation');
const { success } = require('../utils/apiResponse');
const { isOdishaCity } = require('../data/odishaLocations');
const User = require('../models/User');
const { providerIsDiscoverable } = require('../utils/providerCompletion');
const isProviderRole = require('../utils/isProviderRole');
const { createBookingSchema, updateBookingStatusSchema } = require('../validators/bookingValidator');
const { providerTransitions, recordBookingStatus, isTerminalBookingStatus } = require('../utils/bookingLifecycle');
const { createBookingNotification, notifyBookingStatus } = require('../utils/bookingNotifications');
const stopForTerminalBooking = require('./trackingController').stopForTerminalBooking;
const { processReferralReward } = require('./referralController');
const { notifyAdmins } = require('../utils/adminNotify');

const customerPopulate = { path: 'customerId', select: 'name profileImage' };
const providerPopulate = {
  path: 'providerId',
  select: '-privateVerificationDocuments -verificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired -verificationRejectionReason -paymentSetupStatus',
  populate: { path: 'userId', select: 'name profileImage' },
};

function emitStatus(req, booking) {
  const io = req.app.get('io');
  if (io) io.to(`booking:${booking._id}`).emit('booking:status', {
    bookingId: String(booking._id),
    status: booking.status,
    statusHistory: booking.statusHistory,
    arrivedAt: booking.arrivedAt,
  });
}

exports.createBooking = async (req, res) => {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Booking details are invalid' });
  }
  const input = parsed.data;
  if (!isOdishaCity(input.location)) {
    return res.status(400).json({ success: false, message: 'Choose a service location in Odisha' });
  }
  const service = await Service.findById(input.serviceId);
  if (!service || !service.isActive || ['Unavailable', 'Unconfirmed'].includes(service.availability)) {
    return res.status(404).json({ success: false, message: 'Service is not available' });
  }
  if (new Date(input.preferredDate) < new Date(new Date().setHours(0, 0, 0, 0))) {
    return res.status(400).json({ success: false, message: 'Preferred date must be today or later' });
  }
  const provider = await Provider.findById(service.providerId);
  const providerUser = provider ? await User.findById(provider.userId) : null;
  if (!provider || !provider.isDiscoverable || !providerIsDiscoverable(provider, providerUser) || provider.availability !== 'Available') {
    return res.status(400).json({ success: false, message: 'This provider is not accepting bookings' });
  }
  const booking = new Booking({
    customerId: req.user._id,
    providerId: service.providerId,
    serviceId: service._id,
    description: input.description,
    location: input.location,
    preferredDate: input.preferredDate,
    preferredTime: input.preferredTime,
    status: 'Requested',
  });
  recordBookingStatus(booking, 'Requested', req.user._id);
  await booking.save();
  await createBookingNotification(req.app, {
    userId: provider.userId,
    booking,
    eventKey: `booking:${booking._id}:created`,
    type: 'booking.created',
    title: 'New service request',
    message: `A customer requested ${service.title}.`,
  });
  // Notify all admins of the new booking
  notifyAdmins(req.app, {
    eventKey:  `booking:${booking._id}:created:admin`,
    type:      'booking.created',
    title:     'New booking received',
    message:   `${req.user.name} booked "${service.title}".`,
    bookingId: booking._id,
  }).catch(() => {});
  return success(res, booking, 'Booking request submitted', 201);
};

exports.myBookings = async (req, res) => {
  const filter = {};
  if (req.user.role === 'customer') {
    filter.customerId = req.user._id;
  } else if (isProviderRole(req.user.role)) {
    const provider = await Provider.findOne({ userId: req.user._id });
    if (!provider) return success(res, []);
    filter.providerId = provider._id;
  } else {
    return res.status(403).json({ success: false, message: 'Only customers and providers can view personal bookings' });
  }
  const bookings = await Booking.find(filter)
    .populate(customerPopulate)
    .populate(providerPopulate)
    .populate('serviceId')
    .populate('quotationId')
    .sort('-createdAt');
  return success(res, bookings);
};

exports.getBooking = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid booking ID' });
  const booking = await Booking.findById(req.params.id)
    .populate(customerPopulate)
    .populate(providerPopulate)
    .populate('serviceId')
    .populate('quotationId');
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  const provider = await Provider.findOne({ userId: req.user._id });
  const isCustomer = booking.customerId?._id?.equals(req.user._id) || booking.customerId?.equals?.(req.user._id);
  const isProvider = provider && (booking.providerId?._id?.equals(provider._id) || booking.providerId?.equals?.(provider._id));
  if (!isCustomer && !isProvider && req.user.role !== 'admin') return res.status(403).json({ success: false, message: 'Not authorized' });
  return success(res, booking);
};

exports.updateStatus = async (req, res) => {
  const parsed = updateBookingStatusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: 'A valid booking status is required' });
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid booking ID' });
  const booking = await Booking.findById(req.params.id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider || !booking.providerId.equals(provider._id)) return res.status(403).json({ success: false, message: 'Only the assigned provider can update this booking' });

  const requestedStatus = parsed.data.status;
  const nextStatus = requestedStatus === 'Rejected' ? 'Cancelled' : requestedStatus;
  if (!providerTransitions[booking.status]?.includes(requestedStatus)
    && !(requestedStatus === 'Rejected' && providerTransitions[booking.status]?.includes('Cancelled'))) {
    return res.status(400).json({ success: false, message: `Cannot change status from ${booking.status} to ${requestedStatus}` });
  }
  recordBookingStatus(booking, nextStatus, req.user._id);
  if (nextStatus === 'Arrived' && !booking.arrivedAt) booking.arrivedAt = new Date();
  if (nextStatus === 'Cancelled') booking.cancellationReason = 'Provider declined or cancelled the booking.';
  await booking.save();
  emitStatus(req, booking);

  if (isTerminalBookingStatus(nextStatus)) {
    await stopForTerminalBooking(booking._id);
    const io = req.app.get('io');
    if (io) io.to(`booking:${booking._id}`).emit('tracking:stopped', { bookingId: String(booking._id), stoppedAt: new Date() });
  }
  // Award referral rewards when a booking completes
  if (nextStatus === 'Completed') {
    processReferralReward(booking.customerId, booking._id).catch(() => {});
  }
  if (['Rejected', 'Cancelled'].includes(nextStatus)) {
    await Quotation.updateMany({ bookingId: booking._id, status: 'Pending' }, { status: 'Rejected' });
  }
  await notifyBookingStatus(req.app, booking, booking.customerId, 'provider');
  return success(res, booking, 'Booking status updated');
};

exports.cancelBooking = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid booking ID' });
  const booking = await Booking.findById(req.params.id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (!booking.customerId.equals(req.user._id)) return res.status(403).json({ success: false, message: 'Only the customer can cancel this booking' });
  const cancellableStatuses = ['Requested', 'Pending', 'Quoted', 'Accepted', 'Confirmed', 'Provider On The Way', 'Arrived'];
  if (!cancellableStatuses.includes(booking.status)) return res.status(400).json({ success: false, message: 'This booking cannot be cancelled' });
  recordBookingStatus(booking, 'Cancelled', req.user._id);
  booking.cancellationReason = 'Cancelled by customer.';
  await booking.save();
  emitStatus(req, booking);
  await stopForTerminalBooking(booking._id);
  const io = req.app.get('io');
  if (io) io.to(`booking:${booking._id}`).emit('tracking:stopped', { bookingId: String(booking._id), stoppedAt: new Date() });
  await Quotation.updateMany({ bookingId: booking._id, status: 'Pending' }, { status: 'Rejected' });
  const provider = await Provider.findById(booking.providerId).select('userId');
  await notifyBookingStatus(req.app, booking, provider?.userId, 'customer');
  return success(res, booking, 'Booking cancelled');
};
