const Provider = require('../models/Provider');
const Service = require('../models/Service');
const { success } = require('../utils/apiResponse');
const cloudinary = require('../config/cloudinary');
const { cityRegexes, districts, findCity, isOdishaCity } = require('../data/odishaLocations');
const User = require('../models/User');
const Category = require('../models/Category');
const { getProviderCompletion, providerIsDiscoverable, requiredDocumentTypes } = require('../utils/providerCompletion');
const availabilityStatuses = ['Available', 'Unavailable', 'Unconfirmed'];
const workingDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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
  const result = provider.toObject();
  result.profileCompletion = getProviderCompletion(provider, provider.userId);
  return success(res, result);
};

exports.upsertProfile = async (req, res) => {
  const updates = {};
  ['bio', 'workDescription', 'experience', 'serviceAreas', 'categories', 'subcategory', 'skills', 'portfolioImages', 'availability', 'serviceRadius', 'pricing', 'workingDays', 'dateOfBirth'].forEach((key) => {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  });
  if (updates.dateOfBirth !== undefined) {
    const dateOfBirth = new Date(updates.dateOfBirth);
    const adultDate = new Date();
    adultDate.setFullYear(adultDate.getFullYear() - 18);
    if (Number.isNaN(dateOfBirth.getTime()) || dateOfBirth > adultDate) {
      return res.status(400).json({ success: false, message: 'Enter a valid date of birth for an adult provider' });
    }
    if (updates.experience !== undefined) {
      if (updates.experience === '' || !Number.isInteger(Number(updates.experience)) || Number(updates.experience) < 0 || Number(updates.experience) > 80) {
        return res.status(400).json({ success: false, message: 'Enter valid experience in years' });
      }
      updates.experience = Number(updates.experience);
    }
    if (updates.serviceRadius !== undefined) {
      if (updates.serviceRadius === '' || !Number.isFinite(Number(updates.serviceRadius)) || Number(updates.serviceRadius) < 1 || Number(updates.serviceRadius) > 250) {
        return res.status(400).json({ success: false, message: 'Enter a service radius between 1 and 250 km' });
      }
      updates.serviceRadius = Number(updates.serviceRadius);
    }
    updates.dateOfBirth = dateOfBirth;
  }
  if (updates.availability !== undefined && !availabilityStatuses.includes(updates.availability)) {
    return res.status(400).json({ success: false, message: 'Select a valid provider availability status' });
  }
  for (const key of ['serviceAreas', 'categories', 'skills', 'portfolioImages', 'workingDays']) {
    if (updates[key] !== undefined && (!Array.isArray(updates[key]) || updates[key].some((item) => typeof item !== 'string'))) {
      return res.status(400).json({ success: false, message: `${key} must be a list of text values` });
    }
  }
  if (updates.workingDays && updates.workingDays.some((day) => !workingDays.includes(day))) {
    return res.status(400).json({ success: false, message: 'Select valid working days' });
  }
  if (updates.categories) {
    const categories = await Category.find({ name: { $in: updates.categories }, isActive: true }).distinct('name');
    if (categories.length !== updates.categories.length) {
      return res.status(400).json({ success: false, message: 'Select an active service category' });
    }
  }
  if (req.body.name !== undefined && (typeof req.body.name !== 'string' || req.body.name.trim().length < 2 || req.body.name.trim().length > 80)) {
    return res.status(400).json({ success: false, message: 'Enter a valid full name' });
  }
  let userUpdates = {};
  if (req.body.name !== undefined) userUpdates.name = req.body.name.trim();
  if (req.body.address !== undefined) {
    const address = req.body.address;
    if (!address || typeof address !== 'object' || Array.isArray(address)) {
      return res.status(400).json({ success: false, message: 'Enter a valid address' });
    }
    const city = address.city && address.district ? findCity(address.city, address.district) : null;
    if ((address.city && !isOdishaCity(address.city))
      || (address.district && !districts.some((district) => district.name === address.district))
      || (address.city && address.district && !city)) {
      return res.status(400).json({ success: false, message: 'Choose a city and district in Odisha' });
    }
    const pinCode = String(address.pinCode || '').trim();
    if (pinCode && !/^7[5-7]\d{4}$/.test(pinCode)) {
      return res.status(400).json({ success: false, message: 'Enter a valid Odisha PIN code' });
    }
    userUpdates.address = {
      street: String(address.street || '').trim(),
      locality: String(address.locality || '').trim(),
      city: city?.name || String(address.city || ''),
      district: city?.district || String(address.district || ''),
      state: 'Odisha',
      pinCode,
    };
    if (userUpdates.address.street.length > 160 || userUpdates.address.locality.length > 120) {
      return res.status(400).json({ success: false, message: 'Address fields exceed the allowed length' });
    }
  }
  if (req.body.city && req.body.district) {
    const city = findCity(req.body.city, req.body.district);
    if (!city) return res.status(400).json({ success: false, message: 'Choose a city and district in Odisha' });
    updates.city = city.name;
    updates.district = city.district;
  }
  if (updates.pricing !== undefined) {
    if (!updates.pricing || typeof updates.pricing !== 'object' || Array.isArray(updates.pricing)) {
      return res.status(400).json({ success: false, message: 'Enter valid service pricing' });
    }
    const amounts = ['visitingCharges', 'hourlyCharges', 'dailyCharges', 'weeklyCharges', 'emergencyCharges'];
    if (amounts.some((key) => updates.pricing[key] !== undefined && (!Number.isFinite(Number(updates.pricing[key])) || Number(updates.pricing[key]) < 0))) {
      return res.status(400).json({ success: false, message: 'Charges must be non-negative amounts' });
    }
    for (const key of amounts) {
      if (updates.pricing[key] !== undefined) updates.pricing[key] = Number(updates.pricing[key]);
    }
  }
  const providerProfile = await Provider.findOne({ userId: req.user._id });
  const verificationRelevantFields = ['dateOfBirth', 'bio', 'workDescription', 'experience', 'serviceAreas', 'categories', 'subcategory', 'skills', 'city', 'district', 'serviceRadius', 'pricing', 'workingDays'];
  const currentUser = Object.keys(userUpdates).length ? await User.findById(req.user._id) : req.user;
  const providerDetailsChanged = verificationRelevantFields.some((key) => (
    updates[key] !== undefined
    && JSON.stringify(providerProfile?.[key] ?? null) !== JSON.stringify(updates[key] ?? null)
  ));
  const userDetailsChanged = Object.keys(userUpdates).some((key) => (
    JSON.stringify(currentUser?.[key]?.toObject?.() ?? currentUser?.[key] ?? null)
      !== JSON.stringify(userUpdates[key] ?? null)
  ));
  const invalidatesApproval = providerDetailsChanged || userDetailsChanged;
  if (invalidatesApproval) {
    updates.isApproved = false;
    updates.isDiscoverable = false;
    if (['Pending', 'Verified'].includes(providerProfile?.verificationStatus)) updates.verificationStatus = 'not_submitted';
  }
  if (Object.keys(userUpdates).length) {
    await User.findByIdAndUpdate(req.user._id, userUpdates, { runValidators: true });
  }
  let provider = await Provider.findOneAndUpdate(
    { userId: req.user._id },
    updates,
    { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  const user = await User.findById(req.user._id);
  const completion = getProviderCompletion(provider, user);
  provider.profileCompletionStatus = completion.complete ? 'complete' : 'incomplete';
  provider.isDiscoverable = providerIsDiscoverable(provider, user);
  await provider.save();
  const result = hideVerificationDocuments(provider);
  result.profileCompletion = completion;
  result.userId = user;
  return success(res, result, 'Provider profile saved');
};

exports.submitVerification = async (req, res) => {
  const current = await Provider.findOne({ userId: req.user._id });
  if (!current) return res.status(404).json({ success: false, message: 'Provider profile not found' });
  const user = await User.findById(req.user._id);
  const completion = getProviderCompletion(current, user);
  if (!completion.complete) {
    return res.status(400).json({ success: false, message: `Complete these profile sections first: ${completion.missing.join(', ')}` });
  }
  const submittedTypes = new Set(current.privateVerificationDocuments.map((document) => document.verificationType));
  if (!requiredDocumentTypes.every((type) => submittedTypes.has(type))) {
    return res.status(400).json({ success: false, message: 'Upload both Aadhaar and PAN documents before submitting verification' });
  }
  current.profileCompletionStatus = 'complete';
  current.verificationStatus = 'Pending';
  current.verificationRejectionReason = '';
  current.isApproved = false;
  current.isDiscoverable = false;
  current.verificationChecks.aadhaar = 'Pending';
  current.verificationChecks.pan = 'Pending';
  current.verificationChecks.documents = 'Pending';
  await current.save();
  const result = hideVerificationDocuments(current);
  result.profileCompletion = completion;
  return success(res, result, 'Verification submitted');
};

exports.listProviders = async (req, res) => {
  const activeUsers = await User.distinct('_id', { isActive: true });
  const filter = {
    city: { $in: cityRegexes },
    userId: { $in: activeUsers },
    isApproved: true,
    isDiscoverable: true,
    profileCompletionStatus: 'complete',
    verificationStatus: 'Verified',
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
    .select('-verificationDocuments -privateVerificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired -isSeedData -isApproved -isDiscoverable -verificationRejectionReason -paymentSetupStatus')
    .populate('userId', 'name profileImage');
  return success(res, providers);
};

exports.getProvider = async (req, res) => {
  const activeUsers = await User.distinct('_id', { isActive: true });
  const provider = await Provider.findOne({
    _id: req.params.id,
    city: { $in: cityRegexes },
    userId: { $in: activeUsers },
    isApproved: true,
    isDiscoverable: true,
    profileCompletionStatus: 'complete',
    verificationStatus: 'Verified',
  })
    .select('-verificationDocuments -privateVerificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired -isSeedData -isApproved -isDiscoverable -verificationRejectionReason -paymentSetupStatus')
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
  if (!requiredDocumentTypes.includes(verificationType)) {
    return res.status(400).json({ success: false, message: 'Choose Aadhaar or PAN verification' });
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
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found' });
  provider.privateVerificationDocuments = provider.privateVerificationDocuments
    .filter((document) => document.verificationType !== verificationType);
  provider.privateVerificationDocuments.push(...uploads.map((item) => ({
    publicId: item.public_id,
    resourceType: item.resource_type,
    format: item.format,
    verificationType,
  })));
  const submittedTypes = new Set(provider.privateVerificationDocuments.map((document) => document.verificationType));
  provider.verificationChecks[verificationType] = 'Pending';
  provider.verificationChecks.documents = requiredDocumentTypes.every((type) => submittedTypes.has(type)) ? 'Pending' : 'Not submitted';
  provider.verificationStatus = 'not_submitted';
  provider.verificationRejectionReason = '';
  provider.isApproved = false;
  provider.isDiscoverable = false;
  const user = await User.findById(req.user._id);
  const completion = getProviderCompletion(provider, user);
  provider.profileCompletionStatus = completion.complete ? 'complete' : 'incomplete';
  await provider.save();
  const result = hideVerificationDocuments(provider);
  result.profileCompletion = completion;
  return success(res, result, 'Verification documents uploaded privately');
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
