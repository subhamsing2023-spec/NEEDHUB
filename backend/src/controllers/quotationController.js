const { z } = require('zod');
const mongoose = require('mongoose');
const Quotation = require('../models/Quotation');
const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const { success } = require('../utils/apiResponse');
const isProviderRole = require('../utils/isProviderRole');
const { recordBookingStatus } = require('../utils/bookingLifecycle');
const { createBookingNotification, notifyBookingStatus } = require('../utils/bookingNotifications');

const quotationSchema = z.object({
  bookingId: z.string().regex(/^[a-f\d]{24}$/i),
  amount: z.number().finite().positive().max(10000000),
  description: z.string().trim().min(10).max(1000),
  estimatedDuration: z.string().trim().min(2).max(80),
  validUntil: z.string().datetime({ offset: true }),
}).strict();
const responseSchema = z.object({ status: z.enum(['Accepted', 'Rejected']) }).strict();

exports.createQuotation = async (req, res) => {
  const parsed = quotationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Quotation details are invalid' });
  const input = parsed.data;
  const provider = await Provider.findOne({ userId: req.user._id });
  const booking = await Booking.findById(input.bookingId);
  if (!provider || !booking?.providerId.equals(provider._id)) return res.status(403).json({ success: false, message: 'You cannot quote for this booking' });
  if (!['Requested', 'Pending'].includes(booking.status)) return res.status(400).json({ success: false, message: 'Booking is not awaiting a quotation' });
  if (new Date(input.validUntil) <= new Date()) {
    return res.status(400).json({ success: false, message: 'Quotation expiry must be in the future' });
  }
  const quotation = await Quotation.create({
    bookingId: booking._id,
    providerId: provider._id,
    customerId: booking.customerId,
    amount: input.amount,
    description: input.description,
    estimatedDuration: input.estimatedDuration,
    validUntil: input.validUntil,
  });
  booking.quotationId = quotation._id;
  recordBookingStatus(booking, 'Quoted', req.user._id);
  await booking.save();
  await createBookingNotification(req.app, {
    userId: booking.customerId,
    booking,
    eventKey: `booking:${booking._id}:quotation:${quotation._id}`,
    type: 'booking.status',
    title: 'New service quotation',
    message: 'Your provider sent a quotation for a service request.',
  });
  return success(res, quotation, 'Quotation sent', 201);
};

exports.myQuotations = async (req, res) => {
  const filter = isProviderRole(req.user.role)
    ? { providerId: (await Provider.findOne({ userId: req.user._id }))?._id }
    : { customerId: req.user._id };
  const quotations = await Quotation.find(filter).populate('bookingId').sort('-createdAt');
  return success(res, quotations);
};

exports.respond = async (req, res) => {
  const parsed = responseSchema.safeParse(req.body);
  if (!parsed.success || !mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: 'A valid quotation response is required' });
  }
  const quotation = await Quotation.findById(req.params.id);
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });
  if (!quotation.customerId.equals(req.user._id)) return res.status(403).json({ success: false, message: 'Only the customer can respond' });
  if (quotation.status !== 'Pending') return res.status(400).json({ success: false, message: 'Quotation has already been responded to' });
  if (new Date(quotation.validUntil) < new Date()) {
    quotation.status = 'Expired';
    await quotation.save();
    return res.status(400).json({ success: false, message: 'Quotation has expired' });
  }
  const booking = await Booking.findOne({
    _id: quotation.bookingId,
    quotationId: quotation._id,
    status: 'Quoted',
  });
  if (!booking) return res.status(409).json({ success: false, message: 'This quotation is no longer active' });
  quotation.status = parsed.data.status;
  await quotation.save();
  const nextStatus = parsed.data.status === 'Accepted' ? 'Accepted' : 'Cancelled';
  recordBookingStatus(booking, nextStatus, req.user._id);
  if (nextStatus === 'Cancelled') booking.cancellationReason = 'Quotation declined by customer.';
  await booking.save();
  const provider = await Provider.findById(booking.providerId).select('userId');
  await notifyBookingStatus(req.app, booking, provider?.userId, 'customer');
  return success(res, quotation, `Quotation ${parsed.data.status.toLowerCase()}`);
};
