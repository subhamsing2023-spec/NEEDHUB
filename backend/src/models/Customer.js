const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, trim: true, default: '' },
  profilePhoto: { type: String, trim: true, default: '' },
  address: {
    street: { type: String, trim: true, maxlength: 160, default: '' },
    locality: { type: String, trim: true, maxlength: 120, default: '' },
    city: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    state: { type: String, enum: ['Odisha'], default: 'Odisha' },
    pinCode: { type: String, trim: true, default: '' },
  },
}, { timestamps: true });

module.exports = mongoose.models.Customer || mongoose.model('Customer', customerSchema);
