const mongoose = require('mongoose');

const locationSessionSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true },
  sharing: { type: Boolean, default: true, required: true },
  startedAt: { type: Date, required: true, default: Date.now },
  stoppedAt: { type: Date, default: null },
  latestLocation: {
    latitude: { type: Number, min: -90, max: 90, required: true },
    longitude: { type: Number, min: -180, max: 180, required: true },
    accuracy: { type: Number, min: 0, required: true },
    updatedAt: { type: Date, required: true },
  },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

locationSessionSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model('LocationSession', locationSessionSchema);
