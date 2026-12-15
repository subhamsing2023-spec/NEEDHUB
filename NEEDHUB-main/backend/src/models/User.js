const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, trim: true, default: '' },
  password: { type: String, minlength: 8, select: false },
  role: { type: String, enum: ['customer', 'provider', 'serviceProvider', 'admin'], default: 'customer' },
  authProvider: { type: String, enum: ['password', 'google', 'facebook'], default: 'password' },
  oauthSubject: { type: String, select: false },
  profileImage: { type: String, default: '' },
  address: {
    street: { type: String, trim: true, maxlength: 160, default: '' },
    locality: { type: String, trim: true, maxlength: 120, default: '' },
    city: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    state: { type: String, enum: ['Odisha'], default: 'Odisha' },
    pinCode: { type: String, trim: true, default: '' },
  },
  savedListings: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Listing' }],
  referralCode: { type: String, unique: true, sparse: true, trim: true, uppercase: true },
  referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  emailVerified: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  isSeedData: { type: Boolean, default: false, select: false },
  resetPasswordTokenHash: { type: String, select: false },
  resetPasswordExpires: { type: Date, select: false },
}, { timestamps: true });

userSchema.index(
  { authProvider: 1, oauthSubject: 1 },
  { unique: true, partialFilterExpression: { oauthSubject: { $type: 'string' } } },
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function (candidate) {
  return this.password ? bcrypt.compare(candidate, this.password) : false;
};

module.exports = mongoose.model('User', userSchema);
