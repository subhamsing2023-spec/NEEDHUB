const ContactMessage = require('../models/ContactMessage');
const { success } = require('../utils/apiResponse');

exports.create = async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const subject = String(req.body.subject || '').trim();
  const message = String(req.body.message || '').trim();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!name || name.length > 80 || !validEmail || email.length > 254
    || !subject || subject.length > 120 || message.length < 10 || message.length > 3000) {
    return res.status(400).json({ success: false, message: 'Enter a name, valid email, subject, and message of 10–3000 characters' });
  }
  await ContactMessage.create({ name, email, subject, message });
  return success(res, {}, 'Your message has been received', 201);
};

exports.list = async (req, res) => {
  const messages = await ContactMessage.find().sort('-createdAt').limit(100);
  return success(res, messages);
};
