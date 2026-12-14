const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  type: { type: String, enum: ['credit', 'debit'], required: true },
  amount: { type: Number, required: true, min: 0 },
  description: { type: String, required: true, trim: true, maxlength: 300 },
  referenceId: { type: String, default: '' },
}, { timestamps: true });

const walletSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  balance: { type: Number, default: 0, min: 0 },
  transactions: { type: [transactionSchema], default: [] },
}, { timestamps: true });

module.exports = mongoose.models.Wallet || mongoose.model('Wallet', walletSchema);
