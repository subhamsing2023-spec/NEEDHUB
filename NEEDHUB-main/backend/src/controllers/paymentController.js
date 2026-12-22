const crypto     = require('crypto');
const Razorpay   = require('razorpay');
const Payment    = require('../models/Payment');
const Booking    = require('../models/Booking');
const Quotation  = require('../models/Quotation');
const Service    = require('../models/Service');
const Provider   = require('../models/Provider');
const User       = require('../models/User');
const Customer   = require('../models/Customer');
const { success, failure } = require('../utils/apiResponse');
const { notifyAdmins } = require('../utils/adminNotify');

// ── Razorpay instance (lazy-init so missing keys don't crash non-payment routes)
function getRazorpay() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error('Razorpay credentials are not configured in .env');
  }
  return new Razorpay({
    key_id:     process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

const PLATFORM_FEE_PERCENT = 2; // 2% platform fee

function calcFee(serviceCharge) {
  return Math.round(serviceCharge * PLATFORM_FEE_PERCENT / 100);
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/payments/create-order
// Called by the frontend when the customer clicks "Pay Now".
// Creates a Razorpay order and a pending Payment record.
// ─────────────────────────────────────────────────────────────────────────────
exports.createOrder = async (req, res) => {
  const { bookingId } = req.body;
  if (!bookingId) return failure(res, 'Booking ID is required', 400);

  const booking = await Booking.findById(bookingId)
    .populate('serviceId')
    .populate('quotationId');
  if (!booking) return failure(res, 'Booking not found', 404);
  if (!booking.customerId.equals(req.user._id)) {
    return failure(res, 'You are not authorised to pay for this booking', 403);
  }

  // Block duplicate payments
  const existing = await Payment.findOne({ bookingId, status: { $in: ['pending', 'paid'] } });
  if (existing?.status === 'paid') return failure(res, 'This booking has already been paid', 409);
  // A stale pending record from a previous abandoned session should not block a new attempt

  // Determine service charge
  const quotation = booking.quotationId;
  const serviceObj = booking.serviceId;
  const baseAmount = quotation?.amount ?? serviceObj?.price ?? 0;
  if (!baseAmount || baseAmount <= 0) {
    return failure(res, 'Service charge could not be determined — no quotation or service price found', 422);
  }

  const serviceCharge = Math.round(baseAmount);
  const platformFee   = calcFee(serviceCharge);
  const totalAmount   = serviceCharge + platformFee;
  const amountPaise   = totalAmount * 100; // Razorpay expects paise

  const provider = await Provider.findById(booking.providerId);

  let razorpayOrder;
  try {
    const rz = getRazorpay();
    razorpayOrder = await rz.orders.create({
      amount:   amountPaise,
      currency: 'INR',
      receipt:  `bkng_${String(bookingId).slice(-8)}`,
      notes:    { bookingId: String(bookingId), customerId: String(req.user._id) },
    });
  } catch (err) {
    console.error('[payment] Razorpay order creation failed:', err.message);
    return failure(res, 'Payment gateway is unavailable. Try again shortly.', 502);
  }

  // Remove any stale pending or failed records before creating a fresh one
  await Payment.deleteMany({ bookingId, status: { $in: ['pending', 'failed'] } });

  const payment = await Payment.create({
    bookingId,
    customerId:      req.user._id,
    providerId:      booking.providerId,
    serviceId:       booking.serviceId?._id ?? booking.serviceId,
    quotationId:     quotation?._id ?? null,
    serviceCharge,
    platformFee,
    totalAmount,
    razorpayOrderId: razorpayOrder.id,
    status:          'pending',
  });

  return success(res, {
    razorpayOrderId: razorpayOrder.id,
    razorpayKeyId:   process.env.RAZORPAY_KEY_ID,
    amount:          amountPaise,
    currency:        'INR',
    paymentId:       payment._id,
    serviceCharge,
    platformFee,
    totalAmount,
    serviceName:     serviceObj?.title ?? 'Service',
    bookingId:       String(bookingId),
    customerName:    req.user.name,
    customerEmail:   req.user.email,
    customerPhone:   req.user.phone || '',
  }, 'Order created');
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/payments/verify
// Called after Razorpay checkout succeeds on the frontend.
// ─────────────────────────────────────────────────────────────────────────────
exports.verifyPayment = async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature, paymentId, method, methodDetail } = req.body;

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !paymentId) {
    return failure(res, 'Payment verification data is incomplete', 400);
  }

  // Cryptographic signature check
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (expected !== razorpaySignature) {
    // Mark payment as failed
    await Payment.findByIdAndUpdate(paymentId, { status: 'failed', failureReason: 'Signature mismatch' });
    return failure(res, 'Payment signature verification failed', 400);
  }

  const payment = await Payment.findByIdAndUpdate(
    paymentId,
    {
      razorpayPaymentId,
      razorpaySignature,
      status:       'paid',
      paidAt:       new Date(),
      method:       method   || 'razorpay',
      methodDetail: methodDetail || '',
    },
    { new: true },
  );
  if (!payment) return failure(res, 'Payment record not found', 404);

  // Emit real-time events
  const io = req.app.get('io');
  if (io) {
    io.to(`user:${payment.customerId}`).emit('payment:success', {
      paymentId:     String(payment._id),
      transactionId: payment.transactionId,
      totalAmount:   payment.totalAmount,
    });
  }
  notifyAdmins(req.app, {
    eventKey:  `payment:${payment._id}:verified`,
    type:      'payment.success',
    title:     'Payment received',
    message:   `₹${payment.totalAmount} payment verified (${payment.transactionId})`,
    paymentId: payment._id,
    bookingId: payment.bookingId,
  }).catch(() => {});

  return success(res, {
    transactionId: payment.transactionId,
    invoiceNumber: payment.invoiceNumber,
    totalAmount:   payment.totalAmount,
    paidAt:        payment.paidAt,
  }, 'Payment verified successfully');
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/payments/cash
// Record a Cash on Service payment directly (no Razorpay gateway).
// ─────────────────────────────────────────────────────────────────────────────
exports.cashPayment = async (req, res) => {
  const { bookingId } = req.body;
  if (!bookingId) return failure(res, 'Booking ID is required', 400);

  const booking = await Booking.findById(bookingId)
    .populate('serviceId')
    .populate('quotationId');
  if (!booking) return failure(res, 'Booking not found', 404);
  if (!booking.customerId.equals(req.user._id)) {
    return failure(res, 'You are not authorised to pay for this booking', 403);
  }

  const existing = await Payment.findOne({ bookingId, status: 'paid' });
  if (existing) return failure(res, 'This booking has already been paid', 409);

  const baseAmount    = booking.quotationId?.amount ?? booking.serviceId?.price ?? 0;
  const serviceCharge = Math.round(baseAmount);
  const platformFee   = calcFee(serviceCharge);
  const totalAmount   = serviceCharge + platformFee;

  // Remove any pending record for this booking
  await Payment.deleteMany({ bookingId, status: { $in: ['pending', 'failed'] } });

  const payment = await Payment.create({
    bookingId,
    customerId:   req.user._id,
    providerId:   booking.providerId,
    serviceId:    booking.serviceId?._id ?? booking.serviceId,
    quotationId:  booking.quotationId?._id ?? null,
    serviceCharge,
    platformFee,
    totalAmount,
    method:       'cash',
    methodDetail: 'Cash on Service',
    status:       'paid',
    paidAt:       new Date(),
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`user:${req.user._id}`).emit('payment:success', {
      paymentId:     String(payment._id),
      transactionId: payment.transactionId,
      totalAmount:   payment.totalAmount,
    });
  }
  notifyAdmins(req.app, {
    eventKey:  `payment:${payment._id}:cash`,
    type:      'payment.success',
    title:     'Cash payment recorded',
    message:   `₹${payment.totalAmount} cash payment logged (${payment.transactionId})`,
    paymentId: payment._id,
    bookingId: payment.bookingId,
  }).catch(() => {});

  return success(res, {
    transactionId: payment.transactionId,
    invoiceNumber: payment.invoiceNumber,
    totalAmount:   payment.totalAmount,
    paidAt:        payment.paidAt,
  }, 'Cash payment recorded');
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/payments/fail
// Called when Razorpay checkout is dismissed / fails on the frontend.
// ─────────────────────────────────────────────────────────────────────────────
exports.recordFailure = async (req, res) => {
  const { paymentId, reason } = req.body;
  if (paymentId) {
    await Payment.findByIdAndUpdate(paymentId, {
      status: 'failed',
      failureReason: reason || 'Payment dismissed by user',
    });
  }
  return success(res, {}, 'Failure recorded');
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/payments/my
// Customer's own payment history (most recent first, paginated).
// ─────────────────────────────────────────────────────────────────────────────
exports.myPayments = async (req, res) => {
  const page  = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, parseInt(req.query.limit, 10) || 20);
  const skip  = (page - 1) * limit;

  const filter = { customerId: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
    if (req.query.to)   filter.createdAt.$lte = new Date(req.query.to);
  }

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate('bookingId',  'description status')
      .populate('serviceId',  'title category')
      .populate('providerId', 'userId')
      .sort('-createdAt')
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return success(res, { payments, total, page, limit });
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/payments/:id
// Single payment detail (must belong to the requesting customer).
// ─────────────────────────────────────────────────────────────────────────────
exports.getPayment = async (req, res) => {
  const payment = await Payment.findById(req.params.id)
    .populate('bookingId',  'description status preferredDate preferredTime location')
    .populate('serviceId',  'title category price')
    .populate('providerId', 'userId')
    .lean();

  if (!payment) return failure(res, 'Payment not found', 404);
  if (String(payment.customerId) !== String(req.user._id) && req.user.role !== 'admin') {
    return failure(res, 'Not authorised', 403);
  }

  // Enrich with provider user name
  let providerName = '';
  if (payment.providerId?.userId) {
    const pu = await User.findById(payment.providerId.userId).select('name');
    providerName = pu?.name || '';
  }

  // Enrich with customer name/address from Customer collection
  const customer = await Customer.findOne({ userId: payment.customerId })
    .select('name email phone address').lean();

  return success(res, { ...payment, providerName, customer });
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/payments/booking/:bookingId
// Get payment status for a specific booking (used in the Payments section).
// ─────────────────────────────────────────────────────────────────────────────
exports.getByBooking = async (req, res) => {
  const payment = await Payment.findOne({ bookingId: req.params.bookingId })
    .populate('serviceId', 'title category')
    .sort('-createdAt')
    .lean();
  return success(res, payment || null);
};
