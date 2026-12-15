const User = require('../models/User');
const Provider = require('../models/Provider');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const Service = require('../models/Service');
const Payment = require('../models/Payment');
const Complaint = require('../models/Complaint');
const { success, failure } = require('../utils/apiResponse');
const cloudinary = require('../config/cloudinary');
const mongoose = require('mongoose');
const { getProviderCompletion, providerIsDiscoverable, requiredDocumentTypes } = require('../utils/providerCompletion');
const isProviderRole = require('../utils/isProviderRole');
const { bookingStatuses } = require('../utils/bookingLifecycle');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseDateFilter(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

exports.dashboard = async (req, res) => {
  const [users, customers, providers, bookings, pendingProviders, completedBookings, reviews,
         totalPayments, paidPayments, revenueAgg, pendingBookings, recentBookings] = await Promise.all([
    User.countDocuments({ isSeedData: { $ne: true } }),
    User.countDocuments({ role: 'customer', isSeedData: { $ne: true } }),
    User.countDocuments({ role: { $in: ['provider', 'serviceProvider'] }, isSeedData: { $ne: true } }),
    Booking.countDocuments(),
    Provider.countDocuments({ verificationStatus: 'Pending', isSeedData: { $ne: true } }),
    Booking.countDocuments({ status: 'Completed' }),
    Review.countDocuments(),
    Payment.countDocuments(),
    Payment.countDocuments({ status: 'paid' }),
    Payment.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$totalAmount' } } }]),
    Booking.countDocuments({ status: { $in: ['Requested', 'Pending', 'Quoted'] } }),
    Booking.find().sort('-createdAt').limit(5)
      .populate('customerId', 'name')
      .populate('serviceId', 'title')
      .select('status createdAt')
      .lean(),
  ]);
  const totalRevenue = revenueAgg[0]?.total ?? 0;
  return success(res, {
    users, customers, providers, bookings, pendingProviders, completedBookings, reviews,
    totalPayments, paidPayments, totalRevenue, pendingBookings, recentBookings,
  });
};

exports.users = async (req, res) => {
  const filter = { isSeedData: { $ne: true } };
  if (req.query.role) {
    filter.role = isProviderRole(req.query.role) ? { $in: ['provider', 'serviceProvider'] } : req.query.role;
  }
  if (req.query.search) filter.$or = [
    { name: new RegExp(req.query.search, 'i') },
    { email: new RegExp(req.query.search, 'i') },
  ];
  const users = await User.find(filter).select('-password -isSeedData').sort('-createdAt');
  return success(res, users);
};

exports.pendingProviders = async (req, res) => {
  const providers = await Provider.find({ verificationStatus: 'Pending', isSeedData: { $ne: true } })
    .select('-isSeedData -dateOfBirth -privateVerificationDocuments -verificationDocuments')
    .populate('userId', 'name email phone');
  return success(res, providers);
};

exports.verifyProvider = async (req, res) => {
  const provider = await Provider.findOne({ _id: req.params.id, isSeedData: { $ne: true } });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider not found' });
  if (provider.verificationStatus !== 'Pending') {
    return res.status(400).json({ success: false, message: 'Provider has not submitted a verification request' });
  }
  const user = await User.findById(provider.userId);
  if (!user?.isActive) return res.status(400).json({ success: false, message: 'An inactive provider cannot be approved' });
  const completion = getProviderCompletion(provider, user);
  if (!completion.complete) {
    return res.status(400).json({ success: false, message: `Provider profile is incomplete: ${completion.missing.join(', ')}` });
  }
  const submittedTypes = new Set(provider.privateVerificationDocuments.map((document) => document.verificationType));
  if (!requiredDocumentTypes.every((type) => submittedTypes.has(type))) {
    return res.status(400).json({ success: false, message: 'Aadhaar and PAN documents must be submitted before approval' });
  }
  provider.verificationStatus = 'Verified';
  provider.verificationRejectionReason = '';
  provider.profileCompletionStatus = 'complete';
  provider.isApproved = true;
  provider.verificationChecks = {
    aadhaar: 'Verified',
    pan: 'Verified',
    identity: 'Verified',
    address: 'Verified',
    experience: 'Verified',
    documents: 'Verified',
  };
  provider.isDiscoverable = providerIsDiscoverable(provider, user);
  await provider.save();
  const result = provider.toObject();
  delete result.privateVerificationDocuments;
  delete result.verificationDocuments;
  return success(res, result, 'Provider verified');
};

exports.rejectProvider = async (req, res) => {
  const provider = await Provider.findOne({ _id: req.params.id, isSeedData: { $ne: true } });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider not found' });
  if (provider.verificationStatus !== 'Pending') {
    return res.status(400).json({ success: false, message: 'Provider has not submitted a verification request' });
  }
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 3 || reason.length > 1000) {
    return res.status(400).json({ success: false, message: 'Provide a rejection reason between 3 and 1000 characters' });
  }
  provider.verificationStatus = 'Rejected';
  provider.verificationRejectionReason = reason;
  provider.isApproved = false;
  provider.isDiscoverable = false;
  provider.verificationChecks = {
    aadhaar: 'Rejected',
    pan: 'Rejected',
    identity: 'Rejected',
    address: 'Rejected',
    experience: 'Rejected',
    documents: 'Rejected',
  };
  await provider.save();
  const result = provider.toObject();
  delete result.privateVerificationDocuments;
  delete result.verificationDocuments;
  return success(res, result, 'Provider rejected');
};

exports.providerVerificationDocuments = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid provider ID' });
  }
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ success: false, message: 'Cloudinary is not configured' });
  }
  const provider = await Provider.findOne({ _id: req.params.id, isSeedData: { $ne: true } })
    .select('privateVerificationDocuments');
  if (!provider) return res.status(404).json({ success: false, message: 'Provider not found' });
  const expiresAt = Math.floor(Date.now() / 1000) + 300;
  const documents = provider.privateVerificationDocuments.map((document) => ({
    verificationType: document.verificationType,
    uploadedAt: document.uploadedAt,
    url: cloudinary.utils.private_download_url(document.publicId, document.format, {
      resource_type: document.resourceType,
      type: 'authenticated',
      expires_at: expiresAt,
      attachment: true,
    }),
  }));
  return success(res, documents);
};

exports.bookings = async (req, res) => {
  const filter = {};
  if (req.query.status) {
    if (typeof req.query.status !== 'string' || !bookingStatuses.includes(req.query.status)) {
      return res.status(400).json({ success: false, message: 'Invalid booking status filter' });
    }
    filter.status = req.query.status;
  }
  const from = req.query.from ? parseDateFilter(req.query.from) : null;
  const to = req.query.to ? parseDateFilter(req.query.to) : null;
  if ((req.query.from && !from) || (req.query.to && !to) || (from && to && from > to)) {
    return res.status(400).json({ success: false, message: 'Booking date filters must be valid dates with the start on or before the end' });
  }
  if (from || to) {
    filter.preferredDate = {};
    if (from) filter.preferredDate.$gte = from;
    if (to) {
      const endExclusive = new Date(to);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
      filter.preferredDate.$lt = endExclusive;
    }
  }
  if (req.query.category) {
    if (typeof req.query.category !== 'string' || req.query.category.length > 100) {
      return res.status(400).json({ success: false, message: 'Invalid service category filter' });
    }
    const serviceIds = await Service.find({ category: req.query.category }).distinct('_id');
    filter.serviceId = { $in: serviceIds };
  }
  for (const [parameter, roleName, bookingField] of [
    ['customer', 'customer', 'customerId'],
    ['provider', 'provider', 'providerId'],
  ]) {
    const value = req.query[parameter];
    if (!value) continue;
    if (typeof value !== 'string' || value.trim().length > 100) {
      return res.status(400).json({ success: false, message: `Invalid ${parameter} filter` });
    }
    const term = value.trim();
    const matchingUsers = mongoose.Types.ObjectId.isValid(term)
      ? [term]
      : await User.find({
        ...(roleName === 'customer' ? { role: roleName } : { role: { $in: ['provider', 'serviceProvider'] } }),
        $or: [
          { name: new RegExp(escapeRegex(term), 'i') },
          { email: new RegExp(escapeRegex(term), 'i') },
        ],
      }).distinct('_id');
    if (bookingField === 'customerId') {
      filter.customerId = { $in: matchingUsers };
    } else {
      const providerFilter = mongoose.Types.ObjectId.isValid(term)
        ? { $or: [{ _id: term }, { userId: { $in: matchingUsers } }] }
        : { userId: { $in: matchingUsers } };
      filter.providerId = { $in: await Provider.find(providerFilter).distinct('_id') };
    }
  }
  const bookings = await Booking.find(filter)
    .populate('customerId', 'name email profileImage')
    .populate({ path: 'providerId', select: '-privateVerificationDocuments -verificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired -verificationRejectionReason -paymentSetupStatus', populate: { path: 'userId', select: 'name email profileImage' } })
    .populate('serviceId', 'title category price priceType')
    .populate('quotationId', 'amount description estimatedDuration')
    .sort('-preferredDate -createdAt');
  return success(res, bookings);
};

exports.reviews = async (req, res) => {
  const reviews = await Review.find()
    .populate('customerId', 'name email')
    .populate({ path: 'providerId', select: '-privateVerificationDocuments -verificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired', populate: { path: 'userId', select: 'name' } })
    .sort('-createdAt');
  return success(res, reviews);
};

exports.setUserStatus = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ success: false, message: 'isActive must be boolean' });
  user.isActive = req.body.isActive;
  await user.save();
  if (isProviderRole(user.role)) {
    const provider = await Provider.findOne({ userId: user._id });
    if (provider) {
      provider.isDiscoverable = providerIsDiscoverable(provider, user);
      await provider.save();
    }
  }
  return success(res, { id: user._id, isActive: user.isActive }, 'User status updated');
};

// ── Admin: all payments ───────────────────────────────────────────────────────
exports.payments = async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to)   filter.createdAt.$lte = new Date(req.query.to);
  }
  const page  = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, parseInt(req.query.limit, 10) || 30);
  const skip  = (page - 1) * limit;
  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate('customerId', 'name email')
      .populate('serviceId',  'title category')
      .populate('bookingId',  'status')
      .sort('-createdAt')
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);
  return success(res, { payments, total, page, limit });
};

// ── Admin: single payment detail ─────────────────────────────────────────────
exports.getPayment = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return failure(res, 'Invalid payment ID', 400);
  }
  const payment = await Payment.findById(req.params.id)
    .populate('customerId', 'name email phone')
    .populate('serviceId',  'title category price')
    .populate('bookingId',  'status description preferredDate')
    .populate('providerId', 'userId')
    .lean();
  if (!payment) return failure(res, 'Payment not found', 404);
  return success(res, payment);
};

// ── Admin: complaints ─────────────────────────────────────────────────────────
exports.complaints = async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const complaints = await Complaint.find(filter)
    .populate('customerId', 'name email')
    .populate('bookingId',  'status description')
    .sort('-createdAt')
    .lean();
  return success(res, complaints);
};

// ── Admin: update complaint status ────────────────────────────────────────────
exports.updateComplaint = async (req, res) => {
  const complaint = await Complaint.findById(req.params.id);
  if (!complaint) return failure(res, 'Complaint not found', 404);
  const allowed = ['Open', 'In Review', 'Resolved', 'Rejected'];
  if (!allowed.includes(req.body.status)) return failure(res, 'Invalid status', 400);
  complaint.status     = req.body.status;
  complaint.adminNotes = req.body.adminNotes ?? complaint.adminNotes;
  await complaint.save();
  return success(res, complaint, 'Complaint updated');
};

// ── Admin: analytics (revenue over time, bookings by status) ─────────────────
exports.analytics = async (req, res) => {
  const [revenueByMonth, bookingsByStatus, topServices] = await Promise.all([
    Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: {
        _id: { year: { $year: '$paidAt' }, month: { $month: '$paidAt' } },
        revenue: { $sum: '$totalAmount' },
        count:   { $sum: 1 },
      }},
      { $sort: { '_id.year': 1, '_id.month': 1 } },
      { $limit: 12 },
    ]),
    Booking.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Booking.aggregate([
      { $group: { _id: '$serviceId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'services', localField: '_id', foreignField: '_id', as: 'service' } },
      { $unwind: { path: '$service', preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, serviceTitle: '$service.title', category: '$service.category', count: 1 } },
    ]),
  ]);
  return success(res, { revenueByMonth, bookingsByStatus, topServices });
};
