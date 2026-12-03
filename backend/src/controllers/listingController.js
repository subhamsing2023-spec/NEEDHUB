const Listing = require('../models/Listing');
const { findCity, cityNames } = require('../data/odishaLocations');
const { success } = require('../utils/apiResponse');

const categories = ['Electronics', 'Furniture', 'Home Appliances', 'Vehicles', 'Books', 'Fashion', 'Sports Equipment', 'Tools & Equipment', 'Other Items'];
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function validateLocation(location) {
  if (!location || location.state !== 'Odisha' || !findCity(location.city, location.district)) return null;
  const city = findCity(location.city, location.district);
  return {
    city: city.name,
    district: city.district,
    state: 'Odisha',
    locality: String(location.locality || '').trim(),
  };
}

function validateListing(body) {
  const location = validateLocation(body.location);
  if (!location) return { error: 'Select a city and district in Odisha' };
  if (!categories.includes(body.category)) return { error: 'Select a supported item category' };
  if (!['Sell', 'Rent'].includes(body.transactionType)) return { error: 'Select whether the item is for sale or rent' };
  const price = Number(body.price);
  if (!Number.isFinite(price) || price < 0) return { error: 'Enter a valid non-negative price' };
  const availability = body.availability || 'Available';
  if (!['Available', 'Unavailable', 'Unconfirmed'].includes(availability)) {
    return { error: 'Select a valid availability status' };
  }

  return {
    value: {
      title: String(body.title || '').trim(),
      description: String(body.description || '').trim(),
      category: body.category,
      transactionType: body.transactionType,
      price,
      condition: body.condition,
      availability,
      images: Array.isArray(body.images) ? body.images : [],
      location,
    },
  };
}

exports.categories = async (req, res) => success(res, categories);

exports.listListings = async (req, res) => {
  const filter = { isActive: true, availability: { $ne: 'Unavailable' }, 'location.state': 'Odisha' };
  if (req.query.category) filter.category = req.query.category;
  if (req.query.transactionType) filter.transactionType = req.query.transactionType;
  if (req.query.city) {
    if (!cityNames.some((city) => city.toLowerCase() === String(req.query.city).toLowerCase())) {
      return res.status(400).json({ success: false, message: 'Select a city in Odisha' });
    }
    filter['location.city'] = new RegExp(`^${escapeRegex(req.query.city)}$`, 'i');
  }
  if (req.query.district) filter['location.district'] = new RegExp(`^${escapeRegex(req.query.district)}$`, 'i');
  const hasMinPrice = req.query.minPrice !== undefined && String(req.query.minPrice).trim() !== '';
  const hasMaxPrice = req.query.maxPrice !== undefined && String(req.query.maxPrice).trim() !== '';
  if (hasMinPrice || hasMaxPrice) {
    filter.price = {};
    if (hasMinPrice) filter.price.$gte = Number(req.query.minPrice);
    if (hasMaxPrice) filter.price.$lte = Number(req.query.maxPrice);
    if (Object.values(filter.price).some((price) => !Number.isFinite(price) || price < 0)) {
      return res.status(400).json({ success: false, message: 'Enter valid price filters' });
    }
  }
  if (req.query.search) {
    const search = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
    filter.$or = [{ title: search }, { description: search }, { category: search }];
  }
  const limit = Math.min(Math.max(Number(req.query.limit) || 24, 1), 50);
  const listings = await Listing.find(filter)
    .select('-isSeedData -seedKey')
    .populate('ownerId', 'name profileImage')
    .sort('-createdAt')
    .limit(limit);
  return success(res, listings);
};

exports.myListings = async (req, res) => {
  const listings = await Listing.find({ ownerId: req.user._id })
    .sort('-createdAt');
  return success(res, listings);
};

exports.getListing = async (req, res) => {
  const listing = await Listing.findOne({
    _id: req.params.id,
    isActive: true,
    availability: { $ne: 'Unavailable' },
    'location.state': 'Odisha',
  })
    .select('-isSeedData -seedKey')
    .populate('ownerId', 'name profileImage');
  if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
  return success(res, listing);
};

exports.createListing = async (req, res) => {
  const { value, error } = validateListing(req.body);
  if (error) return res.status(400).json({ success: false, message: error });
  if (!value.title || value.title.length > 120 || !value.description || value.description.length > 3000) {
    return res.status(400).json({ success: false, message: 'Enter a title and description within the allowed length' });
  }
  const listing = await Listing.create({ ...value, ownerId: req.user._id });
  return success(res, listing, 'Listing created', 201);
};

exports.updateListing = async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
  const { value, error } = validateListing({
    ...listing.toObject(),
    ...req.body,
    location: req.body.location || listing.location,
  });
  if (error) return res.status(400).json({ success: false, message: error });
  if (!value.title || value.title.length > 120 || !value.description || value.description.length > 3000) {
    return res.status(400).json({ success: false, message: 'Enter a title and description within the allowed length' });
  }
  Object.assign(listing, value);
  await listing.save();
  return success(res, listing, 'Listing updated');
};

exports.deleteListing = async (req, res) => {
  const listing = await Listing.findOneAndUpdate(
    { _id: req.params.id, ownerId: req.user._id },
    { isActive: false },
    { returnDocument: 'after' },
  );
  if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
  return success(res, {}, 'Listing removed');
};
