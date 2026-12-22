const Wallet = require('../models/Wallet');
const { success } = require('../utils/apiResponse');

// GET /api/wallet/my
exports.getMyWallet = async (req, res) => {
  const wallet = await Wallet.findOneAndUpdate(
    { userId: req.user._id },
    { $setOnInsert: { userId: req.user._id, balance: 0, transactions: [] } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  return success(res, {
    balance: wallet.balance,
    transactions: [...wallet.transactions]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 50),
  });
};
