const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { success } = require('../utils/apiResponse');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const Customer = require('../models/Customer');
const Category = require('../models/Category');
const { providerRegisterSchema } = require('../validators/providerValidator');
const { registerSchema } = require('../validators/authValidator');
const ServiceProvider = require('../models/ServiceProvider');
const isProviderRole = require('../utils/isProviderRole');
const { applyReferralCode } = require('./referralController');

const setAuthCookie = (res, token) => {
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

const customerProfile = (user, fields = {}) => Customer.findOneAndUpdate(
  { userId: user._id },
  {
    userId: user._id,
    name: fields.name ?? user.name,
    email: fields.email ?? user.email,
    phone: fields.phone ?? user.phone ?? '',
    profilePhoto: fields.profilePhoto ?? user.profileImage ?? '',
    address: fields.address ?? user.address,
  },
  { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
);

const authResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  profileImage: user.profileImage,
  role: isProviderRole(user.role) ? 'provider' : user.role,
  savedListings: (user.savedListings || []).map(String),
});

exports.register = async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Account information is invalid' });
  }
  if (!parsed.data.termsAccepted) return res.status(400).json({ success: false, message: 'You must accept the terms' });
  const { name, email, phone, password } = parsed.data;
  const normalizedEmail = String(email || '').toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) return res.status(409).json({ success: false, message: 'Email is already registered' });
  if (phone && await User.exists({ phone: String(phone).trim() })) {
    return res.status(409).json({ success: false, message: 'Phone number is already registered' });
  }
  const user = await User.create({ name, email: normalizedEmail, phone, password, role: 'customer' });
  await customerProfile(user);
  // Apply referral code if provided — silent failure on invalid code
  if (parsed.data.referralCode) {
    await applyReferralCode(parsed.data.referralCode, user._id);
  }
  const token = generateToken(user);
  setAuthCookie(res, token);
  return success(res, { user: authResponse(user) }, 'Account created', 201);
};

exports.registerProvider = async (req, res) => {
  const parsed = providerRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Provider information is invalid' });
  }
  const input = parsed.data;
  const email = input.email.toLowerCase();
  const category = await Category.findOne({ name: input.category, isActive: true }).select('name');
  if (!category) return res.status(400).json({ success: false, message: 'Select an active service category' });
  if (await User.exists({ email })) return res.status(409).json({ success: false, message: 'Email is already registered' });
  if (await User.exists({ phone: input.phone })) {
    return res.status(409).json({ success: false, message: 'Phone number is already registered' });
  }

  const user = await User.create({
    name: input.name,
    email,
    phone: input.phone,
    password: input.password,
    role: 'serviceProvider',
  });
  const provider = await ServiceProvider.create({
    userId: user._id,
    dateOfBirth: input.dateOfBirth,
    categories: [category.name],
    profileCompletionStatus: 'incomplete',
    verificationStatus: 'not_submitted',
    isApproved: false,
    isDiscoverable: false,
  });
  const token = generateToken(user);
  setAuthCookie(res, token);
  return success(res, { user: authResponse(user), provider }, 'Provider registration submitted for verification', 201);
};

exports.login = async (req, res) => {
  const expectedRole = req.params.role;
  if (expectedRole && !['customer', 'provider'].includes(expectedRole)) {
    return res.status(404).json({ success: false, message: 'Authentication route not found' });
  }
  const { identifier = req.body.email, password } = req.body;
  const loginIdentifier = String(identifier || '').trim();
  const user = await User.findOne({
    $or: [
      { email: loginIdentifier.toLowerCase() },
      { phone: loginIdentifier },
    ],
  }).select('+password');
  if (!user || !await user.comparePassword(password)) {
    return res.status(401).json({ success: false, message: 'Incorrect email or password' });
  }
  const accountRole = isProviderRole(user.role) ? 'provider' : user.role;
  if (expectedRole && accountRole !== expectedRole) {
    return res.status(403).json({ success: false, message: `Sign in through the ${accountRole} login page` });
  }
  if (!user.isActive) return res.status(403).json({ success: false, message: 'Account has been suspended' });
  if (user.role === 'customer') await customerProfile(user);
  const token = generateToken(user);
  setAuthCookie(res, token);
  return success(res, { user: authResponse(user) }, 'Login successful');
};

exports.oauth = async (req, res) => {
  const { provider } = req.params;
  let identity;
  if (provider === 'google') {
    if (!process.env.GOOGLE_CLIENT_ID || !req.body.credential) {
      return res.status(503).json({ success: false, message: 'Google sign-in is not configured' });
    }
    let response;
    try {
      response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(req.body.credential)}`);
    } catch {
      return res.status(502).json({ success: false, message: 'Google identity verification is unavailable' });
    }
    if (!response.ok) return res.status(401).json({ success: false, message: 'Google credential is invalid or expired' });
    const claims = await response.json();
    if (claims.aud !== process.env.GOOGLE_CLIENT_ID || ![true, 'true'].includes(claims.email_verified) || !claims.sub || !claims.email) {
      return res.status(401).json({ success: false, message: 'Google account could not be verified' });
    }
    identity = { subject: claims.sub, email: claims.email, name: claims.name, photo: claims.picture };
  } else if (provider === 'facebook') {
    if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET || !req.body.accessToken) {
      return res.status(503).json({ success: false, message: 'Facebook sign-in is not configured' });
    }
    let debug;
    let profileResponse;
    try {
      const debugUrl = new URL('https://graph.facebook.com/debug_token');
      debugUrl.searchParams.set('input_token', req.body.accessToken);
      debugUrl.searchParams.set('access_token', `${process.env.FACEBOOK_APP_ID}|${process.env.FACEBOOK_APP_SECRET}`);
      const debugResponse = await fetch(debugUrl);
      if (!debugResponse.ok) return res.status(401).json({ success: false, message: 'Facebook credential is invalid or expired' });
      debug = await debugResponse.json();
      if (!debug.data?.is_valid || debug.data.app_id !== process.env.FACEBOOK_APP_ID) {
        return res.status(401).json({ success: false, message: 'Facebook account could not be verified' });
      }
      const profileUrl = new URL('https://graph.facebook.com/me');
      profileUrl.searchParams.set('fields', 'id,name,email,picture.type(large)');
      profileResponse = await fetch(profileUrl, { headers: { Authorization: `Bearer ${req.body.accessToken}` } });
    } catch {
      return res.status(502).json({ success: false, message: 'Facebook identity verification is unavailable' });
    }
    if (!profileResponse.ok) return res.status(401).json({ success: false, message: 'Facebook account could not be verified' });
    const profile = await profileResponse.json();
    if (!profile.id || profile.id !== debug.data.user_id || !profile.email) {
      return res.status(401).json({ success: false, message: 'Facebook account could not be verified' });
    }
    identity = { subject: profile.id, email: profile.email, name: profile.name, photo: profile.picture?.data?.url };
  } else {
    return res.status(404).json({ success: false, message: 'OAuth provider is not supported' });
  }

  const email = identity.email.toLowerCase().trim();
  let user = await User.findOne({ authProvider: provider, oauthSubject: identity.subject }).select('+oauthSubject');
  if (!user) {
    if (await User.exists({ email })) {
      return res.status(409).json({ success: false, message: 'An account already uses this email. Sign in with that method first.' });
    }
    user = await User.create({
      name: String(identity.name || email.split('@')[0]).slice(0, 80),
      email,
      phone: '',
      profileImage: identity.photo || '',
      password: crypto.randomBytes(48).toString('hex'),
      role: 'customer',
      authProvider: provider,
      oauthSubject: identity.subject,
    });
  }
  if (user.role !== 'customer') return res.status(403).json({ success: false, message: 'Social sign-in is available to customers only' });
  if (!user.isActive) return res.status(403).json({ success: false, message: 'Account has been suspended' });
  await customerProfile(user, { profilePhoto: identity.photo || user.profileImage });
  const token = generateToken(user);
  setAuthCookie(res, token);
  return success(res, { user: authResponse(user) }, 'Signed in with social account');
};

exports.me = async (req, res) => {
  if (req.user.role === 'customer') await customerProfile(req.user);
  const data = {
    id: req.user._id,
    name: req.user.name,
    email: req.user.email,
    phone: req.user.phone,
    role: isProviderRole(req.user.role) ? 'provider' : req.user.role,
    profileImage: req.user.profileImage,
    address: req.user.address,
    createdAt: req.user.createdAt,
    savedListings: (req.user.savedListings || []).map(String),
  };
  if (isProviderRole(req.user.role)) {
    data.provider = await ServiceProvider.findOne({ userId: req.user._id })
      .select('-privateVerificationDocuments -verificationDocuments');
  }
  return success(res, data);
};

exports.logout = async (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
  return success(res, {}, 'Logged out');
};

exports.forgotPassword = async (req, res) => {
  const user = await User.findOne({ email: req.body.email?.toLowerCase() });
  if (!user) return success(res, {}, 'If that account exists, a reset link has been sent');

  const rawToken = crypto.randomBytes(32).toString('hex');
  user.resetPasswordTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${rawToken}`;
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: user.email,
      subject: 'Reset your NEEDHUB password',
      text: `Reset your password using this link: ${resetUrl}\nIt expires in 30 minutes.`,
    });
  }

  const response = { message: 'If that account exists, a reset link has been sent' };
  if (process.env.NODE_ENV !== 'production') response.resetToken = rawToken;
  return res.status(200).json({ success: true, ...response });
};

exports.resetPassword = async (req, res) => {
  if (!req.body.token || !req.body.password || req.body.password.length < 8) {
    return res.status(400).json({ success: false, message: 'Valid reset token and password are required' });
  }
  const tokenHash = crypto.createHash('sha256').update(req.body.token).digest('hex');
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+password');
  if (!user) return res.status(400).json({ success: false, message: 'Reset token is invalid or expired' });
  user.password = req.body.password;
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  return success(res, {}, 'Password reset successful');
};
