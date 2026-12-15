const mongoose = require('mongoose');
const crypto = require('crypto');

// Stores one pending OTP per email address.
// TTL index auto-deletes expired documents after 10 minutes.
const emailOtpSchema = new mongoose.Schema({
  email:     { type: String, required: true, lowercase: true, trim: true, index: true },
  otpHash:   { type: String, required: true },          // sha-256 of the 6-digit code
  expiresAt: { type: Date,   required: true, index: { expireAfterSeconds: 0 } },
  verified:  { type: Boolean, default: false },
  attempts:  { type: Number,  default: 0 },             // brute-force guard
}, { timestamps: true });

// Unique per email so a second request simply upserts, replacing the old OTP.
emailOtpSchema.index({ email: 1 }, { unique: true });

emailOtpSchema.statics.hashOtp = (otp) =>
  crypto.createHash('sha256').update(String(otp)).digest('hex');

emailOtpSchema.statics.generateOtp = () =>
  String(Math.floor(100000 + Math.random() * 900000)); // 6 digits

module.exports = mongoose.models.EmailOtp || mongoose.model('EmailOtp', emailOtpSchema);
