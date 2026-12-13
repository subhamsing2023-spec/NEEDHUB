const mongoose = require('mongoose');
const { bookingStatuses } = require('../utils/bookingLifecycle');

const bookingStatusHistorySchema = new mongoose.Schema({
  status: { type: String, enum: bookingStatuses, required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  changedAt: { type: Date, default: Date.now, required: true },
});

const bookingSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, index: true },
  serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  description: { type: String, required: true },
  location: { type: String, required: true },
  preferredDate: { type: Date, required: true },
  preferredTime: { type: String, required: true },
  status: { type: String, enum: bookingStatuses, default: 'Requested', index: true },
  statusHistory: { type: [bookingStatusHistorySchema], default: [] },
  cancellationReason: { type: String, default: '', maxlength: 300 },
  quotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation', default: null },
  arrivedAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('Booking', bookingSchema);
