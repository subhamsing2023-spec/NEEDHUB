const User = require('../models/User');
const Provider = require('../models/Provider');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const { success } = require('../utils/apiResponse');
const cloudinary = require('../config/cloudinary');
const mongoose = require('mongoose');

exports.dashboard = async (req, res) => {
  const [users, customers, providers, bookings, pendingProviders, completedBookings, reviews] = await Promise.all([
    User.countDocuments({ isSeedData: { $ne: true } }),
    User.countDocuments({ role: 'customer', isSeedData: { $ne: true } }),
    User.countDocuments({ role: 'provider', isSeedData: { $ne: true } }),
    Booking.countDocuments(),
    Provider.countDocuments({ verificationStatus: 'Pending', isSeedData: { $ne: true } }),
    Booking.countDocuments({ status: 'Completed' }),
    Review.countDocuments(),
  ]);
  return success(res, { users, customers, providers, bookings, pendingProviders, completedBookings, reviews });
};

exports.users = async (req, res) => {
  const filter = { isSeedData: { $ne: true } };
  if (req.query.role) filter.role = req.query.role;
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
  if (provider.detailedVerificationRequired) {
    const requiredTypes = ['identity', 'address', 'experience'];
    const submittedTypes = new Set(provider.privateVerificationDocuments.map((document) => document.verificationType));
    if (!requiredTypes.every((type) => submittedTypes.has(type))) {
      return res.status(400).json({ success: false, message: 'Identity, address, and experience documents must be submitted before approval' });
    }
  }
  provider.verificationStatus = 'Verified';
  provider.verificationChecks = {
    identity: 'Verified',
    address: 'Verified',
    experience: 'Verified',
    documents: 'Verified',
  };
  await provider.save();
  const result = provider.toObject();
  delete result.privateVerificationDocuments;
  delete result.verificationDocuments;
  return success(res, result, 'Provider verified');
};

exports.rejectProvider = async (req, res) => {
  const provider = await Provider.findOne({ _id: req.params.id, isSeedData: { $ne: true } });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider not found' });
  provider.verificationStatus = 'Rejected';
  provider.verificationChecks = {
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
  const bookings = await Booking.find()
    .populate('customerId', 'name email')
    .populate({ path: 'providerId', populate: { path: 'userId', select: 'name email' } })
    .populate('serviceId')
    .sort('-createdAt');
  return success(res, bookings);
};

exports.reviews = async (req, res) => {
  const reviews = await Review.find()
    .populate('customerId', 'name email')
    .populate({ path: 'providerId', populate: { path: 'userId', select: 'name' } })
    .sort('-createdAt');
  return success(res, reviews);
};

exports.setUserStatus = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found' });
  if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ success: false, message: 'isActive must be boolean' });
  user.isActive = req.body.isActive;
  await user.save();
  return success(res, { id: user._id, isActive: user.isActive }, 'User status updated');
};
