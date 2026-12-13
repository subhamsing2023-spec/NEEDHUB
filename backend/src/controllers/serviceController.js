const Service = require('../models/Service');
const Provider = require('../models/Provider');
const Category = require('../models/Category');
const cloudinary = require('../config/cloudinary');
const { success } = require('../utils/apiResponse');
const { cityNames, cityRegexes, cities, isOdishaCity } = require('../data/odishaLocations');
const User = require('../models/User');
const { providerIsDiscoverable } = require('../utils/providerCompletion');

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cityLocationRegex = (name) => {
  const city = cities.find((item) => item.name.toLowerCase() === String(name).toLowerCase());
  if (!city) return null;
  return new RegExp(`^${escapeRegex(city.name)}(?:,\\s*(?:Odisha|${escapeRegex(city.district)}))?$`, 'i');
};

function readImageUrls(body) {
  const raw = body.imageUrls ?? body.images ?? [];
  let images = raw;
  if (typeof raw === 'string') {
    try {
      images = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(images) || images.length > 5) return null;
  if (images.some((image) => {
    if (typeof image !== 'string') return true;
    try {
      return !['http:', 'https:'].includes(new URL(image).protocol);
    } catch {
      return true;
    }
  })) return null;
  return images;
}

async function uploadImages(files) {
  if (!files.length) return [];
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return { error: 'Service image uploads require Cloudinary configuration' };
  }
  if (files.some((file) => !file.mimetype.startsWith('image/'))) {
    return { error: 'Only image files can be uploaded for services' };
  }
  const uploads = await Promise.all(files.map((file) => {
    const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    return cloudinary.uploader.upload(dataUri, {
      folder: 'needhub/services',
      resource_type: 'image',
      type: 'upload',
    });
  }));
  return uploads.map((item) => item.secure_url);
}

async function validateCategory(name) {
  return Category.exists({ name, isActive: true });
}

exports.createService = async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) return res.status(404).json({ success: false, message: 'Create a provider profile first' });
  if (!provider.isDiscoverable || !providerIsDiscoverable(provider, req.user)) {
    return res.status(403).json({ success: false, message: 'Complete your profile and receive admin approval before listing services' });
  }
  const { title, description, category, price, priceType = 'starting', location, availability = 'Schedule on request' } = req.body;
  const serviceTitle = String(title || '').trim();
  const serviceDescription = String(description || '').trim();
  const serviceCategory = String(category || '').trim();
  if (!serviceTitle || serviceTitle.length > 120 || !serviceDescription || serviceDescription.length > 2000) {
    return res.status(400).json({ success: false, message: 'Enter a service title and description within the allowed length' });
  }
  const amount = Number(price);
  if (price === undefined || price === null || price === '' || !Number.isFinite(amount) || amount < 0) {
    return res.status(400).json({ success: false, message: 'Enter a valid service price' });
  }
  if (!['fixed', 'hourly', 'starting'].includes(priceType)) return res.status(400).json({ success: false, message: 'Select a valid price type' });
  if (!['Available', 'Unavailable', 'Schedule on request', 'Unconfirmed'].includes(availability)) {
    return res.status(400).json({ success: false, message: 'Select a valid availability status' });
  }
  if (!isOdishaCity(location)) return res.status(400).json({ success: false, message: 'Choose a service city in Odisha' });
  if (!await validateCategory(serviceCategory)) return res.status(400).json({ success: false, message: 'Select an active service category' });
  const images = readImageUrls(req.body);
  if (!images) return res.status(400).json({ success: false, message: 'Enter up to five valid image URLs' });
  if (images.length + (req.files || []).length > 5) {
    return res.status(400).json({ success: false, message: 'Choose up to five service images in total' });
  }
  const uploadedImages = await uploadImages(req.files || []);
  if (!Array.isArray(uploadedImages)) return res.status(503).json({ success: false, message: uploadedImages.error });
  const canonicalLocation = cityNames.find((city) => city.toLowerCase() === location.trim().toLowerCase());
  const service = await Service.create({
    title: serviceTitle,
    description: serviceDescription,
    category: serviceCategory,
    price: amount,
    priceType,
    location: canonicalLocation,
    availability,
    images: [...images, ...uploadedImages],
    providerId: provider._id,
  });
  return success(res, service, 'Service created', 201);
};

exports.listServices = async (req, res) => {
  const activeUsers = await User.distinct('_id', { isActive: true });
  const visibleProviders = await Provider.find({
    userId: { $in: activeUsers },
    city: { $in: cityRegexes },
    isApproved: true,
    isDiscoverable: true,
    profileCompletionStatus: 'complete',
    verificationStatus: 'Verified',
  }).distinct('_id');
  const filter = {
    isActive: true,
    availability: { $ne: 'Unavailable' },
    location: { $in: cityRegexes },
    providerId: { $in: visibleProviders },
  };
  if (req.query.category) filter.category = new RegExp(escapeRegex(req.query.category), 'i');
  if (req.query.location) {
    if (!isOdishaCity(req.query.location)) {
      return res.status(400).json({ success: false, message: 'Select a service city in Odisha' });
    }
    filter.location = cityLocationRegex(req.query.location);
  }
  if (req.query.search) {
    const search = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ title: search }, { description: search }, { category: search }];
  }
  if (req.query.minPrice || req.query.maxPrice) {
    filter.price = {};
    if (req.query.minPrice) filter.price.$gte = Number(req.query.minPrice);
    if (req.query.maxPrice) filter.price.$lte = Number(req.query.maxPrice);
  }
  const services = await Service.find(filter).select('-isSeedData -seedKey').populate({
    path: 'providerId',
    select: '-verificationDocuments -privateVerificationDocuments -dateOfBirth -verificationChecks -isApproved -isDiscoverable -verificationRejectionReason -paymentSetupStatus -isSeedData',
    populate: { path: 'userId', select: 'name profileImage' },
  });
  return success(res, services);
};

exports.myServices = async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  if (!provider) return success(res, []);
  const services = await Service.find({ providerId: provider._id })
    .select('-isSeedData -seedKey')
    .sort('-createdAt');
  return success(res, services);
};

exports.getService = async (req, res) => {
  const service = await Service.findOne({
    _id: req.params.id,
    isActive: true,
    availability: { $ne: 'Unavailable' },
    location: { $in: cityRegexes },
  }).select('-isSeedData -seedKey');
  if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
  const activeUsers = await User.distinct('_id', { isActive: true });
  const provider = await Provider.findOne({
    _id: service.providerId,
    userId: { $in: activeUsers },
    city: { $in: cityRegexes },
    isApproved: true,
    isDiscoverable: true,
    profileCompletionStatus: 'complete',
    verificationStatus: 'Verified',
  })
    .select('-verificationDocuments -privateVerificationDocuments -dateOfBirth -verificationChecks -isApproved -isDiscoverable -verificationRejectionReason -paymentSetupStatus -isSeedData')
    .populate('userId', 'name profileImage phone');
  if (!provider) return res.status(404).json({ success: false, message: 'Service not found' });
  service.providerId = provider;
  return success(res, service);
};

exports.updateService = async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  const service = await Service.findOne({ _id: req.params.id, providerId: provider?._id });
  if (!service) return res.status(404).json({ success: false, message: 'Service not found or not owned by you' });

  const updates = {};
  for (const key of ['title', 'description', 'category', 'price', 'priceType', 'location', 'availability']) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }
  if (updates.title !== undefined) {
    updates.title = String(updates.title).trim();
    if (!updates.title || updates.title.length > 120) return res.status(400).json({ success: false, message: 'Enter a valid service title' });
  }
  if (updates.description !== undefined) {
    updates.description = String(updates.description).trim();
    if (!updates.description || updates.description.length > 2000) return res.status(400).json({ success: false, message: 'Enter a valid service description' });
  }
  if (updates.category !== undefined && !await validateCategory(updates.category)) {
    return res.status(400).json({ success: false, message: 'Select an active service category' });
  }
  if (updates.price !== undefined) {
    updates.price = Number(updates.price);
    if (!Number.isFinite(updates.price) || updates.price < 0) return res.status(400).json({ success: false, message: 'Enter a valid service price' });
  }
  if (updates.priceType !== undefined && !['fixed', 'hourly', 'starting'].includes(updates.priceType)) {
    return res.status(400).json({ success: false, message: 'Select a valid price type' });
  }
  if (updates.availability !== undefined && !['Available', 'Unavailable', 'Schedule on request', 'Unconfirmed'].includes(updates.availability)) {
    return res.status(400).json({ success: false, message: 'Select a valid availability status' });
  }
  if (updates.location !== undefined) {
    if (!isOdishaCity(updates.location)) return res.status(400).json({ success: false, message: 'Choose a service city in Odisha' });
    updates.location = cityNames.find((city) => city.toLowerCase() === updates.location.trim().toLowerCase());
  }
  if (req.body.isActive !== undefined) {
    const isActive = req.body.isActive === true || req.body.isActive === 'true';
    if (![true, false, 'true', 'false'].includes(req.body.isActive)) {
      return res.status(400).json({ success: false, message: 'isActive must be boolean' });
    }
    updates.isActive = isActive;
  }
  if (req.body.images !== undefined || req.body.imageUrls !== undefined) {
    const images = readImageUrls(req.body);
    if (!images) return res.status(400).json({ success: false, message: 'Enter up to five valid image URLs' });
    updates.images = images;
  }
  const uploadedFiles = req.files || [];
  if ((updates.images || service.images).length + uploadedFiles.length > 5) {
    return res.status(400).json({ success: false, message: 'Choose up to five service images in total' });
  }
  const uploadedImages = await uploadImages(uploadedFiles);
  if (!Array.isArray(uploadedImages)) return res.status(503).json({ success: false, message: uploadedImages.error });
  if (uploadedImages.length) updates.images = [...(updates.images || service.images), ...uploadedImages].slice(0, 5);
  Object.assign(service, updates);
  await service.save();
  return success(res, service, 'Service updated');
};

exports.deleteService = async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user._id });
  const service = await Service.findOne({ _id: req.params.id, providerId: provider?._id });
  if (!service) return res.status(404).json({ success: false, message: 'Service not found or not owned by you' });
  service.isActive = false;
  await service.save();
  return success(res, {}, 'Service removed');
};
