const Review = require('../models/Review');
const SampleReview = require('../models/SampleReview');
const Booking = require('../models/Booking');
const Provider = require('../models/Provider');
const { success } = require('../utils/apiResponse');

exports.createReview = async (req, res) => {
  const booking = await Booking.findById(req.body.bookingId);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
  if (!booking.customerId.equals(req.user._id)) return res.status(403).json({ success: false, message: 'Only the customer can review this booking' });
  if (booking.status !== 'Completed') return res.status(400).json({ success: false, message: 'You can review only completed bookings' });
  const review = await Review.create({
    bookingId: booking._id,
    customerId: req.user._id,
    providerId: booking.providerId,
    rating: req.body.rating,
    comment: req.body.comment,
  });
  const stats = await Review.aggregate([
    { $match: { providerId: booking.providerId } },
    { $group: { _id: '$providerId', rating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } },
  ]);
  if (stats[0]) await Provider.findByIdAndUpdate(booking.providerId, { rating: stats[0].rating, totalReviews: stats[0].totalReviews });
  return success(res, review, 'Review submitted', 201);
};

exports.providerReviews = async (req, res) => {
  const reviews = await Review.find({ providerId: req.params.id })
    .populate('customerId', 'name profileImage')
    .sort('-createdAt');
  const sampleReviews = req.query.includeSamples === 'true'
    ? await SampleReview.find({ providerId: req.params.id, isSeedData: true }).sort('-createdAt')
    : [];
  const results = [
    ...reviews.map((review) => ({ ...review.toObject(), isSample: false })),
    ...sampleReviews.map((review) => ({
      _id: review._id,
      providerId: review.providerId,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      isSample: true,
    })),
  ].sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  return success(res, results);
};

exports.myReviews = async (req, res) => {
  const reviews = await Review.find({ customerId: req.user._id })
    .populate('bookingId', 'status')
    .populate({ path: 'providerId', select: '-privateVerificationDocuments -verificationDocuments -dateOfBirth -verificationChecks -detailedVerificationRequired -verificationRejectionReason -paymentSetupStatus', populate: { path: 'userId', select: 'name' } })
    .sort('-createdAt');
  return success(res, reviews);
};
