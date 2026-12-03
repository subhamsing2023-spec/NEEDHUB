const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema({
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, index: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  category: { type: String, required: true, index: true },
  price: { type: Number, required: true, min: 0 },
  priceType: { type: String, enum: ['fixed', 'hourly', 'starting'], default: 'starting' },
  images: [{ type: String }],
  location: { type: String, trim: true, default: '' },
  availability: { type: String, enum: ['Available', 'Unavailable', 'Schedule on request', 'Unconfirmed'], default: 'Schedule on request' },
  isActive: { type: Boolean, default: true },
  isSeedData: { type: Boolean, default: false, select: false },
  seedKey: { type: String, select: false },
}, { timestamps: true });

serviceSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Service', serviceSchema);
