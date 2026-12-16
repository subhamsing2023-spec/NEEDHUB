const Complaint = require('../models/Complaint');
const { success } = require('../utils/apiResponse');

exports.create = async (req, res) => {
  const complaint = await Complaint.create({
    customerId: req.user._id,
    bookingId: req.body.bookingId || null,
    subject: req.body.subject,
    description: req.body.description,
  });
  return success(res, complaint, 'Complaint submitted', 201);
};

exports.myComplaints = async (req, res) => {
  const complaints = await Complaint.find({ customerId: req.user._id }).populate('bookingId', 'status').sort('-createdAt');
  return success(res, complaints);
};

exports.adminList = async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : {};
  const complaints = await Complaint.find(filter)
    .populate('customerId', 'name email')
    .populate('bookingId', 'description status')
    .sort('-createdAt');
  return success(res, complaints);
};

exports.updateStatus = async (req, res) => {
  if (!['Open', 'In Review', 'Resolved', 'Rejected'].includes(req.body.status)) {
    return res.status(400).json({ success: false, message: 'Invalid complaint status' });
  }
  const complaint = await Complaint.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status, adminNotes: req.body.adminNotes || '' },
    { new: true, runValidators: true },
  );
  if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
  return success(res, complaint, 'Complaint updated');
};
