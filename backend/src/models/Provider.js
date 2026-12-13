const mongoose = require('mongoose');

const providerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  dateOfBirth: { type: Date, default: null },
  bio: { type: String, default: '', maxlength: 1000 },
  workDescription: { type: String, default: '', maxlength: 3000 },
  experience: { type: Number, default: null, min: 0 },
  workingDays: [{ type: String, enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] }],
  city: { type: String, trim: true, default: '' },
  district: { type: String, trim: true, default: '' },
  subcategory: { type: String, trim: true, default: '', maxlength: 100 },
  serviceRadius: { type: Number, default: null, min: 1, max: 250 },
  serviceAreas: [{ type: String, trim: true }],
  categories: [{ type: String, trim: true }],
  skills: [{ type: String, trim: true }],
  portfolioImages: [{ type: String, trim: true }],
  pricing: {
    visitingCharges: { type: Number, min: 0, default: 0 },
    hourlyCharges: { type: Number, min: 0, default: 0 },
    dailyCharges: { type: Number, min: 0, default: 0 },
    weeklyCharges: { type: Number, min: 0, default: 0 },
    emergencyCharges: { type: Number, min: 0, default: 0 },
    customServiceCharges: [{
      name: { type: String, trim: true, maxlength: 100 },
      amount: { type: Number, min: 0 },
    }],
  },
  profileCompletionStatus: { type: String, enum: ['incomplete', 'complete'], default: 'incomplete' },
  verificationStatus: { type: String, enum: ['not_submitted', 'Pending', 'Verified', 'Rejected'], default: 'not_submitted' },
  verificationRejectionReason: { type: String, trim: true, maxlength: 1000, default: '' },
  isApproved: { type: Boolean, default: false },
  isDiscoverable: { type: Boolean, default: false, index: true },
  verificationDocuments: [{ type: String }],
  detailedVerificationRequired: { type: Boolean, default: false },
  privateVerificationDocuments: [{
    publicId: { type: String, required: true },
    resourceType: { type: String, enum: ['image', 'raw'], required: true },
    format: { type: String, required: true },
    verificationType: { type: String, enum: ['aadhaar', 'pan', 'identity', 'address', 'experience'], required: true },
    uploadedAt: { type: Date, default: Date.now },
  }],
  verificationChecks: {
    aadhaar: { type: String, enum: ['Not submitted', 'Pending', 'Verified', 'Rejected'], default: 'Not submitted' },
    pan: { type: String, enum: ['Not submitted', 'Pending', 'Verified', 'Rejected'], default: 'Not submitted' },
    identity: { type: String, enum: ['Not submitted', 'Pending', 'Verified', 'Rejected'], default: 'Not submitted' },
    address: { type: String, enum: ['Not submitted', 'Pending', 'Verified', 'Rejected'], default: 'Not submitted' },
    experience: { type: String, enum: ['Not submitted', 'Pending', 'Verified', 'Rejected'], default: 'Not submitted' },
    documents: { type: String, enum: ['Not submitted', 'Pending', 'Verified', 'Rejected'], default: 'Not submitted' },
  },
  rating: { type: Number, default: 0, min: 0, max: 5 },
  totalReviews: { type: Number, default: 0, min: 0 },
  availability: { type: String, enum: ['Available', 'Unavailable', 'Unconfirmed'], default: 'Unconfirmed' },
  paymentSetupStatus: { type: String, enum: ['not_configured', 'complete'], default: 'not_configured' },
  isSeedData: { type: Boolean, default: false, select: false },
}, { timestamps: true });

providerSchema.index({ city: 1, categories: 1, verificationStatus: 1 });
module.exports = mongoose.model('Provider', providerSchema);
