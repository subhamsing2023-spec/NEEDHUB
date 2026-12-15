const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User',    required: true, index: true },
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
  eventKey:  { type: String, required: true },
  type: {
    type: String,
    enum: [
      'booking.created', 'booking.status', 'booking.completed', 'booking.cancelled',
      'payment.success', 'payment.failed',
      'provider.approved', 'provider.rejected',
      'admin.alert',
    ],
    required: true,
  },
  title:   { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 300 },
  isRead:  { type: Boolean, default: false, index: true },
  readAt:  { type: Date, default: null },
}, { timestamps: true });

notificationSchema.index({ userId: 1, eventKey: 1 }, { unique: true });
notificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
