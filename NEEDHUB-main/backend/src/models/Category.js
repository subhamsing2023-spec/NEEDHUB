const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, default: '' },
  icon: { type: String, trim: true, default: 'Wrench' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

categorySchema.index({ name: 1, isActive: 1 });
module.exports = mongoose.model('Category', categorySchema);
