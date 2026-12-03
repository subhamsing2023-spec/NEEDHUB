const Feedback = require('../models/Feedback');
const { success } = require('../utils/apiResponse');

const categories = ['Products', 'Services', 'Platform', 'Support', 'Other'];

exports.published = async (req, res) => {
  const feedback = await Feedback.find({ status: 'Published' })
    .populate('userId', 'name')
    .sort('-createdAt')
    .limit(50);
  return success(res, feedback);
};

exports.create = async (req, res) => {
  const rating = Number(req.body.rating);
  const message = String(req.body.message || '').trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
  }
  if (!categories.includes(req.body.category)) {
    return res.status(400).json({ success: false, message: 'Select a feedback category' });
  }
  if (message.length < 10 || message.length > 1500) {
    return res.status(400).json({ success: false, message: 'Feedback must be between 10 and 1500 characters' });
  }
  const feedback = await Feedback.create({
    userId: req.user._id,
    rating,
    category: req.body.category,
    message,
  });
  return success(res, { id: feedback._id, status: feedback.status }, 'Feedback submitted for review', 201);
};

exports.pending = async (req, res) => {
  const feedback = await Feedback.find({ status: 'Pending' })
    .populate('userId', 'name email')
    .sort('createdAt');
  return success(res, feedback);
};

exports.updateStatus = async (req, res) => {
  if (!['Published', 'Rejected'].includes(req.body.status)) {
    return res.status(400).json({ success: false, message: 'Status must be Published or Rejected' });
  }
  const feedback = await Feedback.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status },
    { returnDocument: 'after', runValidators: true },
  );
  if (!feedback) return res.status(404).json({ success: false, message: 'Feedback not found' });
  return success(res, feedback, 'Feedback status updated');
};
