const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderRole: { type: String, enum: ['customer', 'provider'], required: true },
  receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true, trim: true, maxlength: 2000 },
  clientMessageId: { type: String, required: true, maxlength: 80, match: /^[\w-]{8,80}$/ },
  readAt: { type: Date, default: null },
}, { timestamps: true });

messageSchema.index(
  { bookingId: 1, senderId: 1, clientMessageId: 1 },
  { unique: true, partialFilterExpression: { clientMessageId: { $type: 'string' } } },
);
messageSchema.index({ bookingId: 1, createdAt: -1 });
messageSchema.index({ receiverId: 1, readAt: 1 });

module.exports = mongoose.model('Message', messageSchema);
