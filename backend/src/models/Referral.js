const mongoose = require('mongoose');

// Tracks each referral relationship: who referred whom, and whether the reward was credited
const referralSchema = new mongoose.Schema({
  referrerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  referredId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  // Status progression: pending -> registered -> rewarded
  status: {
    type: String,
    enum: ['pending', 'registered', 'rewarded'],
    default: 'registered',
  },
  rewardedAt: { type: Date, default: null },
  // bookingId that triggered the reward
  triggerBookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
}, { timestamps: true });

module.exports = mongoose.models.Referral || mongoose.model('Referral', referralSchema);
