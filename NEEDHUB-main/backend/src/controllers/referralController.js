const crypto = require('crypto');
const User = require('../models/User');
const Referral = require('../models/Referral');
const Wallet = require('../models/Wallet');
const { success, failure } = require('../utils/apiResponse');

const REFERRAL_REWARD = 50; // ₹50 per successful referral

// Generate a unique 8-character referral code for a user
async function generateUniqueCode(userId) {
  // Deterministic first try: uppercase hex of first 4 bytes of userId hash
  let code = crypto
    .createHash('sha256')
    .update(String(userId))
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  let attempts = 0;
  while (await User.exists({ referralCode: code, _id: { $ne: userId } })) {
    code = crypto.randomBytes(4).toString('hex').toUpperCase();
    attempts++;
    if (attempts > 10) throw new Error('Could not generate unique referral code');
  }
  return code;
}

// Ensure a wallet exists for a user (upsert pattern)
async function ensureWallet(userId) {
  return Wallet.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, balance: 0, transactions: [] } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

// GET /api/referral/my  — returns the authenticated user's referral info + stats + history
exports.getMyReferral = async (req, res) => {
  const userId = req.user._id;

  // Ensure the user has a referral code, generate one if missing
  let user = req.user;
  if (!user.referralCode) {
    const code = await generateUniqueCode(userId);
    user = await User.findByIdAndUpdate(userId, { referralCode: code }, { new: true });
  }

  const wallet = await ensureWallet(userId);

  // All referrals this user initiated
  const referrals = await Referral.find({ referrerId: userId })
    .populate('referredId', 'name email createdAt')
    .populate('triggerBookingId', 'status')
    .sort('-createdAt')
    .lean();

  const totalReferrals = referrals.length;
  const successfulReferrals = referrals.filter((r) => r.status === 'rewarded').length;
  const totalRewardsEarned = successfulReferrals * REFERRAL_REWARD;

  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  const referralLink = `${frontendUrl}/register?ref=${user.referralCode}`;

  return success(res, {
    referralCode: user.referralCode,
    referralLink,
    rewardAmount: REFERRAL_REWARD,
    walletBalance: wallet.balance,
    stats: { totalReferrals, successfulReferrals, totalRewardsEarned },
    referrals: referrals.map((r) => ({
      _id: r._id,
      referredUser: r.referredId
        ? { name: r.referredId.name, email: r.referredId.email }
        : null,
      status: r.status,
      createdAt: r.createdAt,
      rewardedAt: r.rewardedAt,
    })),
  });
};

// Called internally (from bookingController) when a booking reaches "Completed"
// Awards ₹50 to both the referred customer and the referrer
exports.processReferralReward = async (bookingCustomerId, bookingId) => {
  const customer = await User.findById(bookingCustomerId);
  if (!customer || !customer.referredBy) return; // not a referred user

  // Find the referral record for this customer
  const referral = await Referral.findOne({
    referrerId: customer.referredBy,
    referredId: bookingCustomerId,
    status: 'registered', // only process once
  });
  if (!referral) return; // already rewarded or no record

  // Check this is their FIRST completed booking
  const Booking = require('../models/Booking');
  const previousCompleted = await Booking.countDocuments({
    customerId: bookingCustomerId,
    status: 'Completed',
    _id: { $ne: bookingId },
  });
  if (previousCompleted > 0) return; // not first booking

  // Credit ₹50 to the referred customer
  await Wallet.findOneAndUpdate(
    { userId: bookingCustomerId },
    {
      $inc: { balance: REFERRAL_REWARD },
      $push: {
        transactions: {
          type: 'credit',
          amount: REFERRAL_REWARD,
          description: `Referral reward — your first booking was completed`,
          referenceId: String(bookingId),
        },
      },
    },
    { upsert: true, new: true },
  );

  // Credit ₹50 to the referrer
  await Wallet.findOneAndUpdate(
    { userId: customer.referredBy },
    {
      $inc: { balance: REFERRAL_REWARD },
      $push: {
        transactions: {
          type: 'credit',
          amount: REFERRAL_REWARD,
          description: `Referral reward — ${customer.name} completed their first booking`,
          referenceId: String(bookingId),
        },
      },
    },
    { upsert: true, new: true },
  );

  // Mark referral as rewarded
  referral.status = 'rewarded';
  referral.rewardedAt = new Date();
  referral.triggerBookingId = bookingId;
  await referral.save();
};

// POST /api/referral/apply   — apply a referral code during registration (called from authController)
// This is an internal helper, also exposed as a route for flexibility
exports.applyReferralCode = async (referralCode, newUserId) => {
  if (!referralCode) return;
  const code = String(referralCode).trim().toUpperCase();
  const referrer = await User.findOne({ referralCode: code });
  if (!referrer) return; // invalid code — silently ignore (don't break registration)
  if (String(referrer._id) === String(newUserId)) return; // self-referral guard

  // Store referredBy on the new user
  await User.findByIdAndUpdate(newUserId, { referredBy: referrer._id });

  // Create referral record
  const existing = await Referral.findOne({ referredId: newUserId });
  if (!existing) {
    await Referral.create({
      referrerId: referrer._id,
      referredId: newUserId,
      status: 'registered',
    });
  }
};

// GET /api/referral/validate/:code  — check if a code is valid (used by registration page)
exports.validateCode = async (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  if (!code || code.length < 6) return failure(res, 'Invalid referral code', 400);
  const referrer = await User.findOne({ referralCode: code }).select('name');
  if (!referrer) return failure(res, 'Referral code not found', 404);
  return success(res, { valid: true, referrerName: referrer.name });
};
