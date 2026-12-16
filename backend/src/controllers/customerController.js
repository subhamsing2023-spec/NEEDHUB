const Customer = require('../models/Customer');
const User = require('../models/User');
const { success } = require('../utils/apiResponse');
const cloudinary = require('../config/cloudinary');
const { findCity, districts } = require('../data/odishaLocations');

const syncProfile = async (user, fields = {}) => Customer.findOneAndUpdate(
  { userId: user._id },
  {
    userId: user._id,
    name: fields.name ?? user.name,
    email: user.email,
    phone: fields.phone ?? user.phone ?? '',
    profilePhoto: fields.profilePhoto ?? user.profileImage ?? '',
    address: fields.address ?? user.address,
  },
  { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
);

exports.getProfile = async (req, res) => success(res, await syncProfile(req.user));

exports.updateProfile = async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) {
    if (typeof req.body.name !== 'string' || req.body.name.trim().length < 2 || req.body.name.trim().length > 80) {
      return res.status(400).json({ success: false, message: 'Name must be between 2 and 80 characters' });
    }
    updates.name = req.body.name.trim();
  }
  if (req.body.phone !== undefined) {
    if (typeof req.body.phone !== 'string' || req.body.phone.trim().length > 20) {
      return res.status(400).json({ success: false, message: 'Enter a valid phone number' });
    }
    updates.phone = req.body.phone.trim();
  }
  if (req.body.address !== undefined) {
    const address = req.body.address;
    if (!address || typeof address !== 'object' || Array.isArray(address)) {
      return res.status(400).json({ success: false, message: 'Enter a valid address' });
    }
    const city = address.city || address.district ? findCity(address.city, address.district) : null;
    if (address.state && address.state !== 'Odisha') {
      return res.status(400).json({ success: false, message: 'Choose a location in Odisha' });
    }
    if ((address.city || address.district) && !city) {
      return res.status(400).json({ success: false, message: 'Choose a city and district in Odisha' });
    }
    const pinCode = String(address.pinCode || '').trim();
    if (pinCode && !/^7[5-7]\d{4}$/.test(pinCode)) {
      return res.status(400).json({ success: false, message: 'Enter a valid Odisha PIN code' });
    }
    const allowedDistricts = districts.map((item) => item.name);
    const district = city?.district || String(address.district || '').trim();
    if (district && !allowedDistricts.includes(district)) {
      return res.status(400).json({ success: false, message: 'Choose a district in Odisha' });
    }
    const street = String(address.street || '').trim();
    const locality = String(address.locality || '').trim();
    if (street.length > 160 || locality.length > 120) {
      return res.status(400).json({ success: false, message: 'Address fields exceed the allowed length' });
    }
    updates.address = {
      street,
      locality,
      city: city?.name || '',
      district,
      state: 'Odisha',
      pinCode,
    };
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, { returnDocument: 'after', runValidators: true });
  return success(res, await syncProfile(user), 'Customer profile updated');
};

exports.uploadProfilePhoto = async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Choose an image to upload' });
  if (!req.file.mimetype.startsWith('image/')) {
    return res.status(400).json({ success: false, message: 'Profile photo must be an image' });
  }
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ success: false, message: 'Cloudinary is not configured' });
  }
  const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  const uploaded = await cloudinary.uploader.upload(dataUri, {
    folder: 'needhub/customer-profiles',
    resource_type: 'image',
  });
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { profileImage: uploaded.secure_url },
    { returnDocument: 'after', runValidators: true },
  );
  const customer = await syncProfile(user, { profilePhoto: uploaded.secure_url });
  return success(res, customer, 'Profile photo uploaded');
};
