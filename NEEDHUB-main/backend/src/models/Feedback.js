const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  category: {
    type: String,
    required: true,
    enum: ['Products', 'Services', 'Platform', 'Support', 'Other'],
  },
  message: { type: String, required: true, trim: true, minlength: 10, maxlength: 1500 },
  status: { type: String, enum: ['Pending', 'Published', 'Rejected'], default: 'Pending', index: true },
}, { timestamps: true });

module.exports = mongoose.model('Feedback', feedbackSchema);
