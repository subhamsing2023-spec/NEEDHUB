const mongoose = require('mongoose');

const sampleReviewSchema = new mongoose.Schema({
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true, trim: true, maxlength: 1000 },
  isSeedData: { type: Boolean, default: true, select: false },
  seedKey: { type: String, required: true, select: false },
}, { timestamps: true });

sampleReviewSchema.index({ seedKey: 1 }, { unique: true });

module.exports = mongoose.model('SampleReview', sampleReviewSchema);
