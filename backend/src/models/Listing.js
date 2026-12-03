const mongoose = require('mongoose');
const { cityNames, districts } = require('../data/odishaLocations');

const listingSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 3000 },
  category: {
    type: String,
    required: true,
    enum: ['Electronics', 'Furniture', 'Home Appliances', 'Vehicles', 'Books', 'Fashion', 'Sports Equipment', 'Tools & Equipment', 'Other Items'],
    index: true,
  },
  transactionType: { type: String, required: true, enum: ['Sell', 'Rent'], index: true },
  price: { type: Number, required: true, min: 0 },
  condition: { type: String, enum: ['New', 'Like new', 'Good', 'Fair'], default: 'Good' },
  images: [{ type: String }],
  availability: { type: String, enum: ['Available', 'Unavailable', 'Unconfirmed'], default: 'Available' },
  isSeedData: { type: Boolean, default: false, select: false },
  seedKey: { type: String, select: false },
  location: {
    city: { type: String, required: true, enum: cityNames },
    district: { type: String, required: true, enum: districts.map((district) => district.name) },
    state: { type: String, required: true, enum: ['Odisha'], default: 'Odisha' },
    locality: { type: String, trim: true, maxlength: 120, default: '' },
  },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

listingSchema.index({ 'location.state': 1, 'location.district': 1, 'location.city': 1, category: 1, isActive: 1 });
listingSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Listing', listingSchema);
