const mongoose = require('mongoose');
const crypto = require('crypto');

// Generates INV-YYYYMM-XXXXXX
function generateInvoiceNumber() {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${ym}-${rand}`;
}

const paymentSchema = new mongoose.Schema({
  // References
  bookingId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Booking',   required: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User',      required: true, index: true },
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider',  required: true },
  serviceId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Service',   required: true },
  quotationId:{ type: mongoose.Schema.Types.ObjectId, ref: 'Quotation', default: null },

  // Amount breakdown
  serviceCharge: { type: Number, required: true, min: 0 },   // base service amount (from quotation or booking)
  platformFee:   { type: Number, required: true, min: 0, default: 0 },
  totalAmount:   { type: Number, required: true, min: 0 },   // serviceCharge + platformFee (paise for Razorpay)

  // Invoice
  invoiceNumber: { type: String, unique: true, default: generateInvoiceNumber },

  // Payment method
  method: {
    type: String,
    enum: ['upi', 'card', 'netbanking', 'cash', 'razorpay', 'wallet'],
    default: 'razorpay',
  },
  methodDetail: { type: String, default: '' }, // e.g. "Google Pay", "HDFC NetBanking"

  // Razorpay identifiers
  razorpayOrderId:   { type: String, default: '' },
  razorpayPaymentId: { type: String, default: '' },
  razorpaySignature: { type: String, default: '' },

  // Transaction ID shown to users (human-readable)
  transactionId: { type: String, unique: true, sparse: true },

  // Status
  status: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded'],
    default: 'pending',
    index: true,
  },

  failureReason: { type: String, default: '' },
  paidAt:        { type: Date, default: null },
}, { timestamps: true });

// Auto-generate a human-readable transaction ID on first save
paymentSchema.pre('save', function (next) {
  if (!this.transactionId) {
    const ts  = Date.now().toString(36).toUpperCase();
    const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
    this.transactionId = `TXN-${ts}-${rnd}`;
  }
  next();
});

module.exports = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
