const Provider = require('../models/Provider');
const Service = require('../models/Service');
const { success } = require('../utils/apiResponse');
const cloudinary = require('../config/cloudinary');
const { cityRegexes, findCity } = require('../data/odishaLocations');
const User = require('../models/User');
const availabilityStatuses = ['Available', 'Unavailable', 'Unconfirmed'];

const hideVerificationDocuments = (provider) => {
  const result = provider.toObject ? provider.toObject() : { ...provider };
  delete result.privateVerificationDocuments;
  delete result.verificationDocuments;
  return result;
};

exports.getProfile = async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id })
    .select('-privateVerificationDocuments -verificationDocuments')
    .populate('userId', 'name email phone profileImage address');
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found' });
  return success(res, provider);
};

exports.upsertProfile = async (req, res) => {
  const updates = {};
  ['bio', 'workDescription', 'experience', 'serviceAreas', 'categories', 'subcategory', 'skills', 'portfolioImages', 'availability', 'serviceRadius', 'pricing'].forEach((key) => {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  });
  if (updates.availability !== undefined && !availabilityStatuses.includes(updates.availability)) {
    return res.status(400).json({ success: false, message: 'Select a valid provider availability status' });
  }
  for (const key of ['serviceAreas', 'categories', 'skills', 'portfolioImages']) {
    if (updates[key] !== undefined && (!Array.isArray(updates[key]) || updates[key].some((item) => typeof item !== 'string'))) {
      return res.status(400).json({ success: false, message: `${key} must be a list of text values` });
    }
  }
  if (req.body.city !== undefined || req.body.district !== undefined) {
    const city = findCity(req.body.city, req.body.district);
    if (!city) return res.status(400).json({ success: false, message: 'Choose a city and district in Odisha' });
    updates.city = city.name;
    updates.district = city.district;
  }
  if (updates.pricing !== undefined) {
    if (!updates.pricing || typeof updates.pricing !== 'object' || Array.isArray(updates.pricing)) {
      return res.status(400).json({ success: false, message: 'Enter valid service pricing' });
    }
    const amounts = ['visitingCharges', 'hourlyCharges', 'dailyCharges', 'emergencyCharges'];
    if (amounts.some((key) => updates.pricing[key] !== undefined && (!Number.isFinite(Number(updates.pricing[key])) || Number(updates.pricing[key]) < 0))) {
      return res.status(400).json({ success: false, message: 'Charges must be non-negative amounts' });
    }
  }
  const providerProfile = await Provider.findOne({ userId: req.user._id });
  const verificationRelevantFields = ['bio', 'workDescription', 'experience', 'serviceAreas', 'categories', 'subcategory', 'skills', 'city', 'district', 'serviceRadius', 'pricing'];
  if (providerProfile?.detailedVerificationRequired && verificationRelevantFields.some((key) => updates[key] !== undefined)) {
    updates.verificationStatus = 'Pending';
    updates.verificationChecks = {
      identity: providerProfile.privateVerificationDocuments.some((document) => document.verificationType === 'identity') ? 'Pending' : 'Not submitted',
      address: providerProfile.privateVerificationDocuments.some((document) => document.verificationType === 'address') ? 'Pending' : 'Not submitted',
      experience: providerProfile.privateVerificationDocuments.some((document) => document.verificationType === 'experience') ? 'Pending' : 'Not submitted',
      documents: providerProfile.privateVerificationDocuments.length ? 'Pending' : 'Not submitted',
    };
  }
  const provider = await Provider.findOneAndUpdate(
    { userId: req.user._id },
    updates,
    { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  return success(res, hideVerificationDocuments(provider), 'Provider profile saved');
};

exports.submitVerification = async (req, res) => {
  const { bio, experience, city: cityName, district, serviceAreas, categories } = req.body;
  const availability = req.body.availability ?? 'Unconfirmed';
  if (!availabilityStatuses.includes(availability)) {
    return res.status(400).json({ success: false, message: 'Select a valid provider availability status' });
  }
  const city = findCity(cityName, district);
  if (!city) return res.status(400).json({ success: false, message: 'Choose a city and district in Odisha' });
  const current = await Provider.findOne({ userId: req.user._id });
  const hasDocuments = (type) => current?.privateVerificationDocuments?.some((document) => document.verificationType === type);
  const provider = await Provider.findOneAndUpdate(
    { userId: req.user._id },
    {
      bio,
      experience,
      city: city.name,
      district: city.district,
      serviceAreas,
      categories,
      availability,
      verificationStatus: 'Pending',
      verificationChecks: {
        identity: hasDocuments('identity') ? 'Pending' : 'Not submitted',
        address: hasDocuments('address') ? 'Pending' : 'Not submitted',
        experience: hasDocuments('experience') ? 'Pending' : 'Not submitted',
        documents: current?.privateVerificationDocuments?.length ? 'Pending' : 'Not submitted',
      },
    },
    { returnDocument: 'after', upsert: true, runValidators: true },
  );
  return success(res, hideVerificationDocuments(provider), 'Verification submitted');
};

exports.listProviders = async (req, res) => {
  const filter = {
    city: { $in: cityRegexes },
    $or: [{ verificationStatus: 'Verified' }, { isSeedData: true }],
  };
  if (req.query.city) {
    if (!cityRegexes.some((expression) => expression.test(String(req.query.city)))) {
      return res.status(400).json({ success: false, message: 'Select a city in Odisha' });
    }
    filter.city = new RegExp(`^${String(req.query.city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  }
  if (req.query.district) filter.district = req.query.district;
  if (req.query.category) filter.categories = req.query.category;
  if (req.query.verified === 'true') filter.verificationStatus = 'Verified';
  if (req.query.search) {
    const search = String(req.query.search).trim().slice(0, 80);
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchingUsers = await User.find({ name: new RegExp(escaped, 'i'), isActive: true }).distinct('_id');
    const searchExpression = new RegExp(escaped, 'i');
    filter.$and = [
      { $or: [{ userId: { $in: matchingUsers } }, { categories: searchExpression }, { subcategory: searchExpression }, { skills: searchExpression }, { bio: searchExpression }] },
    ];
  }
  const providers = await Provider.find(filter)
    .select('-verificationDocuments -privateVerificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired -isSeedData')
    .populate('userId', 'name profileImage');
  return success(res, providers);
};

exports.getProvider = async (req, res) => {
  const provider = await Provider.findOne({
    _id: req.params.id,
    city: { $in: cityRegexes },
    $or: [{ verificationStatus: 'Verified' }, { isSeedData: true }],
  })
    .select('-verificationDocuments -privateVerificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired -isSeedData')
    .populate('userId', 'name profileImage');
  if (!provider) return res.status(404).json({ success: false, message: 'Provider not found' });
  const services = await Service.find({
    providerId: provider._id,
    isActive: true,
    availability: { $ne: 'Unavailable' },
    location: { $in: cityRegexes },
  }).select('-isSeedData -seedKey');
  return success(res, { provider, services });
};

exports.uploadVerificationDocuments = async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ success: false, message: 'No documents uploaded' });
  const verificationType = req.body.verificationType;
  if (!['identity', 'address', 'experience'].includes(verificationType)) {
    return res.status(400).json({ success: false, message: 'Choose identity, address, or experience verification' });
  }
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ success: false, message: 'Cloudinary is not configured' });
  }
  const uploads = await Promise.all(req.files.map((file) => {
    const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    return cloudinary.uploader.upload(dataUri, {
      folder: 'needhub/provider-verification',
      resource_type: file.mimetype === 'application/pdf' ? 'raw' : 'image',
      type: 'authenticated',
    });
  }));
  const provider = await Provider.findOneAndUpdate(
    { userId: req.user._id },
    {
      $push: {
        privateVerificationDocuments: {
          $each: uploads.map((item) => ({
            publicId: item.public_id,
            resourceType: item.resource_type,
            format: item.format,
            verificationType,
          })),
        },
      },
      $set: { verificationStatus: 'Pending', [`verificationChecks.${verificationType}`]: 'Pending', 'verificationChecks.documents': 'Pending' },
    },
    { returnDocument: 'after', upsert: true },
  );
  return success(res, hideVerificationDocuments(provider), 'Verification documents uploaded');
};

exports.uploadPortfolioImages = async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ success: false, message: 'Choose at least one work photo' });
  if (req.files.some((file) => !file.mimetype.startsWith('image/'))) {
    return res.status(400).json({ success: false, message: 'Previous work uploads must be images' });
  }
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ success: false, message: 'Cloudinary is not configured' });
  }
  const uploads = await Promise.all(req.files.map((file) => {
    const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    return cloudinary.uploader.upload(dataUri, {
      folder: 'needhub/provider-portfolio',
      resource_type: 'image',
    });
  }));
  const provider = await Provider.findOneAndUpdate(
    { userId: req.user._id },
    { $addToSet: { portfolioImages: { $each: uploads.map((item) => item.secure_url) } } },
    { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  return success(res, hideVerificationDocuments(provider), 'Work photos uploaded');
};
