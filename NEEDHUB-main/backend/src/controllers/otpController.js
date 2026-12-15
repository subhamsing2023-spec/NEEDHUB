const nodemailer = require('nodemailer');
const EmailOtp   = require('../models/EmailOtp');
const User       = require('../models/User');
const { success, failure } = require('../utils/apiResponse');

// ── mailer (re-uses SMTP config already in .env) ─────────────────────────────
function getTransporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return null;
  return nodemailer.createTransport({
    host:   process.env.SMTP_HOST,
    port:   Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth:   { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

async function sendOtpEmail(email, otp) {
  const transporter = getTransporter();
  if (!transporter) {
    // SMTP not configured — log OTP to console so dev can test without email
    console.info(`[OTP] No SMTP configured. OTP for ${email}: ${otp}`);
    return;
  }
  await transporter.sendMail({
    from:    process.env.SMTP_FROM || process.env.SMTP_USER,
    to:      email,
    subject: 'Your NEEDHUB verification code',
    text:    `Your verification code is: ${otp}\n\nIt expires in 10 minutes. Do not share it with anyone.`,
    html:    `<p>Your NEEDHUB verification code is:</p>
              <h2 style="letter-spacing:6px;font-family:monospace">${otp}</h2>
              <p>It expires in <strong>10 minutes</strong>. Do not share it with anyone.</p>`,
  });
}

// ── POST /api/auth/otp/send ───────────────────────────────────────────────────
// Generates and sends a 6-digit OTP to the given email.
// Works for pre-registration (email not in DB yet) and post-registration
// (email already registered but not yet verified — emailVerified === false).
exports.sendOtp = async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return failure(res, 'A valid email address is required', 400);
  }

  const otp      = EmailOtp.generateOtp();
  const otpHash  = EmailOtp.hashOtp(otp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min

  // Upsert: one record per email, replacing any previous OTP
  await EmailOtp.findOneAndUpdate(
    { email },
    { email, otpHash, expiresAt, verified: false, attempts: 0 },
    { upsert: true, setDefaultsOnInsert: true },
  );

  try {
    await sendOtpEmail(email, otp);
  } catch (err) {
    console.error('[OTP] Failed to send email:', err.message);
    return failure(res, 'Verification email could not be sent. Check your connection and try again.', 502);
  }

  return success(res, {}, 'Verification code sent');
};

// ── POST /api/auth/otp/verify ─────────────────────────────────────────────────
// Verifies the OTP. On success marks the record verified = true and,
// if the email belongs to a User, sets emailVerified = true on that user.
exports.verifyOtp = async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const otp   = String(req.body.otp   || '').trim();
  if (!email || !otp) return failure(res, 'Email and verification code are required', 400);

  const record = await EmailOtp.findOne({ email });
  if (!record) return failure(res, 'No verification code was sent to this email', 404);
  if (record.verified) return success(res, { verified: true }, 'Email already verified');
  if (record.expiresAt < new Date()) return failure(res, 'Verification code has expired. Request a new one.', 410);

  // Brute-force guard: max 5 attempts
  if (record.attempts >= 5) {
    return failure(res, 'Too many incorrect attempts. Request a new verification code.', 429);
  }

  const hash = EmailOtp.hashOtp(otp);
  if (hash !== record.otpHash) {
    await EmailOtp.findByIdAndUpdate(record._id, { $inc: { attempts: 1 } });
    return failure(res, 'Incorrect verification code', 400);
  }

  // Mark verified
  await EmailOtp.findByIdAndUpdate(record._id, { verified: true });

  // If a User document exists for this email, mark their email as verified
  await User.findOneAndUpdate({ email }, { emailVerified: true });

  return success(res, { verified: true }, 'Email verified successfully');
};

// ── GET /api/auth/otp/status?email=... ───────────────────────────────────────
// Returns whether a given email is already OTP-verified (for UI polling).
exports.otpStatus = async (req, res) => {
  const email = String(req.query.email || '').toLowerCase().trim();
  if (!email) return failure(res, 'Email is required', 400);
  const record = await EmailOtp.findOne({ email });
  return success(res, { verified: Boolean(record?.verified) });
};
