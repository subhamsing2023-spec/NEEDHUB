const User = require('../models/User');
const Listing = require('../models/Listing');
const mongoose = require('mongoose');
const { success } = require('../utils/apiResponse');
const cloudinary = require('../config/cloudinary');
const { districts, findCity } = require('../data/odishaLocations');
const Customer = require('../models/Customer');
const Provider = require('../models/Provider');
const { getProviderCompletion, providerIsDiscoverable } = require('../utils/providerCompletion');
const isProviderRole = require('../utils/isProviderRole');

exports.profile = async (req, res) => success(res, req.user);

exports.savedListings = async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'savedListings',
    match: { isActive: true },
    populate: { path: 'ownerId', select: 'name' },
  });
  return success(res, (user?.savedListings || []).filter(Boolean));
};

exports.saveListing = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.listingId)) {
    return res.status(400).json({ success: false, message: 'Invalid listing ID' });
  }
  const listing = await Listing.findOne({ _id: req.params.listingId, isActive: true }).select('_id');
  if (!listing) return res.status(404).json({ success: false, message: 'Active listing not found' });
  await User.updateOne({ _id: req.user._id }, { $addToSet: { savedListings: listing._id } });
  return success(res, { listingId: String(listing._id) }, 'Listing saved');
};

exports.removeSavedListing = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.listingId)) {
    return res.status(400).json({ success: false, message: 'Invalid listing ID' });
  }
  await User.updateOne({ _id: req.user._id }, { $pull: { savedListings: req.params.listingId } });
  return success(res, { listingId: req.params.listingId }, 'Listing removed from saved items');
};

exports.updateProfile = async (req, res) => {
  const updates = {};
  ['name', 'phone', 'profileImage'].forEach((key) => {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  });
  if (req.body.address !== undefined) {
    const address = req.body.address;
    if (!address || typeof address !== 'object' || Array.isArray(address)) {
      return res.status(400).json({ success: false, message: 'Enter a valid Odisha address' });
    }
    const hasCityOrDistrict = Boolean(address.city || address.district);
    if ((address.state && address.state !== 'Odisha') || (hasCityOrDistrict && !findCity(address.city, address.district))) {
      return res.status(400).json({ success: false, message: 'Choose a city and district in Odisha' });
    }
    if (address.pinCode && !/^7[5-7]\d{4}$/.test(String(address.pinCode).trim())) {
      return res.status(400).json({ success: false, message: 'Enter a valid Odisha PIN code' });
    }
    const allowedDistricts = districts.map((district) => district.name);
    updates.address = {
      street: String(address.street || '').trim(),
      locality: String(address.locality || '').trim(),
      city: address.city ? findCity(address.city, address.district).name : '',
      district: address.district || '',
      state: 'Odisha',
      pinCode: String(address.pinCode || '').trim(),
    };
    if (updates.address.district && !allowedDistricts.includes(updates.address.district)) {
      return res.status(400).json({ success: false, message: 'Choose a district in Odisha' });
    }
    if (updates.address.street.length > 160 || updates.address.locality.length > 120) {
      return res.status(400).json({ success: false, message: 'Address fields exceed the allowed length' });
    }
  }
  const user = await User.findByIdAndUpdate(req.user._id, updates, { returnDocument: 'after', runValidators: true });
  if (isProviderRole(user.role)) {
    const provider = await Provider.findOne({ userId: user._id });
    if (provider) {
      const personalDetailsChanged = updates.name !== undefined || updates.address !== undefined;
      if (personalDetailsChanged) {
        provider.isApproved = false;
        if (['Pending', 'Verified'].includes(provider.verificationStatus)) provider.verificationStatus = 'not_submitted';
      }
      const completion = getProviderCompletion(provider, user);
      provider.profileCompletionStatus = completion.complete ? 'complete' : 'incomplete';
      provider.isDiscoverable = providerIsDiscoverable(provider, user);
      await provider.save();
    }
  }
  if (user.role === 'customer') {
    await Customer.findOneAndUpdate(
      { userId: user._id },
      {
        userId: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        profilePhoto: user.profileImage,
        address: user.address,
      },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    );
  }
  return success(res, user, 'Profile updated');
};

exports.uploadProfileImage = async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No image uploaded' });
  if (!req.file.mimetype.startsWith('image/')) {
    return res.status(400).json({ success: false, message: 'Profile photo must be an image' });
  }
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ success: false, message: 'Cloudinary is not configured' });
  }
  const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  const uploaded = await cloudinary.uploader.upload(dataUri, { folder: 'needhub/profiles', resource_type: 'image' });
  const user = await User.findByIdAndUpdate(req.user._id, { profileImage: uploaded.secure_url }, { returnDocument: 'after' });
  if (isProviderRole(user.role)) {
    const provider = await Provider.findOne({ userId: user._id });
    if (provider) {
      const completion = getProviderCompletion(provider, user);
      provider.profileCompletionStatus = completion.complete ? 'complete' : 'incomplete';
      provider.isDiscoverable = providerIsDiscoverable(provider, user);
      await provider.save();
    }
  }
  if (user.role === 'customer') {
    await Customer.findOneAndUpdate(
      { userId: user._id },
      { userId: user._id, name: user.name, email: user.email, phone: user.phone, profilePhoto: user.profileImage, address: user.address },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    );
  }
  return success(res, user, 'Profile image uploaded');
};
