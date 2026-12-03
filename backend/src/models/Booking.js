const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, index: true },
  serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  description: { type: String, required: true },
  location: { type: String, required: true },
  preferredDate: { type: Date, required: true },
  preferredTime: { type: String, required: true },
  status: { type: String, enum: ['Pending', 'Quoted', 'Confirmed', 'In Progress', 'Completed', 'Cancelled', 'Rejected'], default: 'Pending', index: true },
  quotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation', default: null },
}, { timestamps: true });

module.exports = mongoose.model('Booking', bookingSchema);
