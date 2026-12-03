const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const Service = require('../models/Service');
const Quotation = require('../models/Quotation');
const { success } = require('../utils/apiResponse');
const { isOdishaCity } = require('../data/odishaLocations');

exports.createBooking = async (req, res) => {
  if (!isOdishaCity(req.body.location)) {
    return res.status(400).json({ success: false, message: 'Choose a service location in Odisha' });
  }
  const service = await Service.findById(req.body.serviceId);
  if (!service || !service.isActive || ['Unavailable', 'Unconfirmed'].includes(service.availability)) {
    return res.status(404).json({ success: false, message: 'Service is not available' });
  }
  if (!req.body.preferredDate || new Date(req.body.preferredDate) < new Date(new Date().setHours(0, 0, 0, 0))) {
    return res.status(400).json({ success: false, message: 'Preferred date must be today or later' });
  }
  const provider = await Provider.findById(service.providerId);
  if (!provider || provider.verificationStatus !== 'Verified' || provider.availability !== 'Available') {
    return res.status(400).json({ success: false, message: 'This provider is not accepting bookings' });
  }
  const booking = await Booking.create({
    customerId: req.user._id,
    providerId: service.providerId,
    serviceId: service._id,
    description: req.body.description,
    location: req.body.location,
    preferredDate: req.body.preferredDate,
    preferredTime: req.body.preferredTime,
  });
  return success(res, booking, 'Booking request submitted', 201);
};

exports.myBookings = async (req, res) => {
  let filter = {};
  if (req.user.role === 'customer') filter.customerId = req.user._id;
  if (req.user.role === 'provider') {
    const provider = await Provider.findOne({ userId: req.user._id });
    filter.providerId = provider?._id;
  }
  const bookings = await Booking.find(filter)
    .populate('customerId', 'name phone profileImage')
    .populate({ path: 'providerId', populate: { path: 'userId', select: 'name profileImage' } })
    .populate('serviceId')
    .populate('quotationId')
    .sort('-createdAt');
  return success(res, bookings);
};

exports.getBooking = async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('customerId', 'name phone')
    .populate({ path: 'providerId', populate: { path: 'userId', select: 'name phone profileImage' } })
    .populate('serviceId')
    .populate('quotationId');
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  const provider = await Provider.findOne({ userId: req.user._id });
  const isCustomer = booking.customerId._id.equals(req.user._id);
  const isProvider = provider && booking.providerId._id.equals(provider._id);
  if (!isCustomer && !isProvider && req.user.role !== 'admin') return res.status(403).json({ success: false, message: 'Not authorized' });
  return success(res, booking);
};

exports.updateStatus = async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider || !booking.providerId.equals(provider._id)) return res.status(403).json({ success: false, message: 'Only the assigned provider can update this booking' });
  const allowed = {
    Pending: ['Rejected'],
    Quoted: ['Rejected'],
    Confirmed: ['In Progress', 'Cancelled'],
    'In Progress': ['Completed'],
  };
  const next = req.body.status;
  if (!allowed[booking.status]?.includes(next)) return res.status(400).json({ success: false, message: `Cannot change status from ${booking.status} to ${next}` });
  booking.status = next;
  await booking.save();
  if (next === 'Rejected') {
    await Quotation.updateMany({ bookingId: booking._id, status: 'Pending' }, { status: 'Rejected' });
  }
  return success(res, booking, 'Booking status updated');
};

exports.cancelBooking = async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (!booking.customerId.equals(req.user._id)) return res.status(403).json({ success: false, message: 'Only the customer can cancel this booking' });
  if (['Completed', 'Cancelled', 'In Progress'].includes(booking.status)) return res.status(400).json({ success: false, message: 'This booking cannot be cancelled' });
  booking.status = 'Cancelled';
  await booking.save();
  await Quotation.updateMany({ bookingId: booking._id, status: 'Pending' }, { status: 'Rejected' });
  return success(res, booking, 'Booking cancelled');
};
