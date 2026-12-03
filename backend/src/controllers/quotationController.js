const Quotation = require('../models/Quotation');
const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const { success } = require('../utils/apiResponse');

exports.createQuotation = async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  const booking = await Booking.findById(req.body.bookingId);
  if (!provider || !booking?.providerId.equals(provider._id)) return res.status(403).json({ success: false, message: 'You cannot quote for this booking' });
  if (booking.status !== 'Pending') return res.status(400).json({ success: false, message: 'Booking is not awaiting a quotation' });
  if (!req.body.validUntil || new Date(req.body.validUntil) <= new Date()) {
    return res.status(400).json({ success: false, message: 'Quotation expiry must be in the future' });
  }
  const quotation = await Quotation.create({
    bookingId: booking._id,
    providerId: provider._id,
    customerId: booking.customerId,
    amount: req.body.amount,
    description: req.body.description,
    estimatedDuration: req.body.estimatedDuration,
    validUntil: req.body.validUntil,
  });
  booking.quotationId = quotation._id;
  booking.status = 'Quoted';
  await booking.save();
  return success(res, quotation, 'Quotation sent', 201);
};

exports.myQuotations = async (req, res) => {
  const filter = req.user.role === 'provider'
    ? { providerId: (await Provider.findOne({ userId: req.user._id }))?._id }
    : { customerId: req.user._id };
  const quotations = await Quotation.find(filter).populate('bookingId').sort('-createdAt');
  return success(res, quotations);
};

exports.respond = async (req, res) => {
  const quotation = await Quotation.findById(req.params.id);
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });
  if (!quotation.customerId.equals(req.user._id)) return res.status(403).json({ success: false, message: 'Only the customer can respond' });
  if (quotation.status !== 'Pending') return res.status(400).json({ success: false, message: 'Quotation has already been responded to' });
  if (new Date(quotation.validUntil) < new Date()) {
    quotation.status = 'Expired';
    await quotation.save();
    return res.status(400).json({ success: false, message: 'Quotation has expired' });
  }
  if (!['Accepted', 'Rejected'].includes(req.body.status)) return res.status(400).json({ success: false, message: 'Invalid response' });
  const booking = await Booking.findOne({
    _id: quotation.bookingId,
    quotationId: quotation._id,
    status: 'Quoted',
  });
  if (!booking) return res.status(409).json({ success: false, message: 'This quotation is no longer active' });
  quotation.status = req.body.status;
  await quotation.save();
  booking.status = req.body.status === 'Accepted' ? 'Confirmed' : 'Rejected';
  await booking.save();
  return success(res, quotation, `Quotation ${req.body.status.toLowerCase()}`);
};
