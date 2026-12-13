process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_for_needhub_api';
process.env.JWT_EXPIRES_IN = '1h';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/needhub_test';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const request = require('supertest');
const mongoose = require('mongoose');
const { io: connectSocket } = require('socket.io-client');
const app = require('../src/app');
const initializeSocket = require('../src/socket');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Listing = require('../src/models/Listing');
const Feedback = require('../src/models/Feedback');
const ContactMessage = require('../src/models/ContactMessage');
const Provider = require('../src/models/Provider');
const Service = require('../src/models/Service');
const SampleReview = require('../src/models/SampleReview');
const Booking = require('../src/models/Booking');
const Message = require('../src/models/Message');
const Notification = require('../src/models/Notification');
const LocationSession = require('../src/models/LocationSession');
const { createBookingNotification } = require('../src/utils/bookingNotifications');
const generateToken = require('../src/utils/generateToken');
const Category = require('../src/models/Category');
const { cityRegexes } = require('../src/data/odishaLocations');
const authCookie = (response) => response.headers['set-cookie']
  .find((cookie) => cookie.startsWith('token='))
  .split(';')[0];
const emitWithAck = (socket, event, ...args) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`${event} acknowledgement timed out`)), 5000);
  socket.emit(event, ...args, (result) => {
    clearTimeout(timer);
    resolve(result);
  });
});
const waitForSocketEvent = (socket, event) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    socket.off(event, onEvent);
    reject(new Error(`${event} event timed out`));
  }, 5000);
  const onEvent = (payload) => {
    clearTimeout(timer);
    resolve(payload);
  };
  socket.once(event, onEvent);
});
const providerRegistrationPayload = ({ email, name, category = 'Home Services' }) => ({
  name,
  dateOfBirth: '1990-05-10',
  phone: '9876500009',
  email,
  password: 'TestPassword123',
  address: {
    street: '22 Test Road',
    locality: 'Central Area',
    city: 'Bhubaneswar',
    district: 'Khordha',
    state: 'Odisha',
    pinCode: '751001',
  },
  category,
  subcategory: 'General',
  skills: ['installation', 'repairs'],
  experience: 4,
  workDescription: 'Residential installation and repair work for local customers.',
  city: 'Bhubaneswar',
  district: 'Khordha',
  serviceRadius: 20,
  pricing: {
    visitingCharges: 100,
    hourlyCharges: 250,
    dailyCharges: 1200,
    emergencyCharges: 500,
    customServiceCharges: [],
  },
  termsAccepted: true,
});

async function prepareApprovedProvider(userId, category, verificationStatus = 'Verified') {
  await User.findByIdAndUpdate(userId, {
    profileImage: 'https://images.example.test/provider-profile.jpg',
    address: {
      street: '22 Test Road',
      locality: 'Central Area',
      city: 'Bhubaneswar',
      district: 'Khordha',
      state: 'Odisha',
      pinCode: '751001',
    },
  });
  return Provider.findOneAndUpdate(
    { userId },
    {
      dateOfBirth: new Date('1990-05-10'),
      workDescription: 'Residential installation and repair work for local customers.',
      experience: 4,
      city: 'Bhubaneswar',
      district: 'Khordha',
      subcategory: 'General',
      serviceRadius: 20,
      serviceAreas: ['Bhubaneswar'],
      categories: [category],
      skills: ['installation', 'repairs'],
      workingDays: ['Monday', 'Tuesday'],
      pricing: { hourlyCharges: 250 },
      verificationStatus,
      profileCompletionStatus: 'complete',
      isApproved: verificationStatus === 'Verified',
      isDiscoverable: verificationStatus === 'Verified',
      availability: 'Available',
      privateVerificationDocuments: [
        { publicId: `provider-${userId}-aadhaar`, resourceType: 'image', format: 'jpg', verificationType: 'aadhaar' },
        { publicId: `provider-${userId}-pan`, resourceType: 'image', format: 'jpg', verificationType: 'pan' },
      ],
    },
    { returnDocument: 'after', runValidators: true },
  );
}

test.before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await User.deleteMany({ email: /@needhub-api-test\.test$/ });
  await Category.findOneAndUpdate(
    { name: 'Home Services' },
    { $setOnInsert: { name: 'Home Services', description: 'Local household services.' } },
    { upsert: true, setDefaultsOnInsert: true },
  );
});

test.after(async () => {
  await Customer.deleteMany({ email: /@needhub-api-test\.test$/ });
  await User.deleteMany({ email: /@needhub-api-test\.test$/ });
  await mongoose.disconnect();
});

test('health endpoint responds', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.database, 'connected');
});

test('product categories cover the Odisha marketplace', async () => {
  const response = await request(app).get('/api/listings/categories');
  assert.deepEqual(response.body.data, [
    'Electronics', 'Furniture', 'Home Appliances', 'Vehicles', 'Books',
    'Fashion', 'Sports Equipment', 'Tools & Equipment', 'Other Items',
  ]);
});

test('customer can register and access profile', async () => {
  const registration = await request(app).post('/api/auth/register').send({
    name: 'API Test Customer',
    email: 'customer@needhub-api-test.test',
    phone: '9876500001',
    password: 'TestPassword123',
    role: 'customer',
    termsAccepted: true,
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.body.data.token, undefined);
  const invalidLogin = await request(app).post('/api/auth/login').send({
    email: 'customer@needhub-api-test.test',
    password: 'IncorrectPassword123',
  });
  assert.equal(invalidLogin.status, 401);
  assert.equal(invalidLogin.body.message, 'Incorrect email or password');
  const login = await request(app).post('/api/auth/login').send({
    email: 'customer@needhub-api-test.test',
    password: 'TestPassword123',
  });
  assert.equal(login.status, 200);
  assert.match(login.headers['set-cookie'].join(';'), /HttpOnly/i);
  const profile = await request(app).get('/api/users/profile').set('Cookie', authCookie(login));
  assert.equal(profile.status, 200);
  assert.equal(profile.body.data.email, 'customer@needhub-api-test.test');
  const customerProfile = await request(app).get('/api/customers/me').set('Cookie', authCookie(login));
  assert.equal(customerProfile.status, 200);
  assert.equal(customerProfile.body.data.phone, '9876500001');
  assert.equal(customerProfile.body.data.name, 'API Test Customer');
  const logout = await request(app).post('/api/auth/logout');
  assert.equal(logout.status, 200);
  assert.match(logout.headers['set-cookie'][0], /^token=/);
});

test('provider registration creates an incomplete, private provider profile and preserves provider login', async () => {
  const email = `onboarding-${Date.now()}@needhub-provider-onboarding-test.test`;
  let userId;
  let providerId;
  let adminId;
  let serviceId;
  try {
    const genericProviderRegistration = await request(app).post('/api/auth/register').send({
      name: 'Not a separate provider flow',
      email,
      phone: '9876500099',
      password: 'TestPassword123',
      role: 'provider',
      termsAccepted: true,
    });
    assert.equal(genericProviderRegistration.status, 400);
    const invalidProviderDetails = await request(app).post('/api/auth/provider/register').send({
      name: 'Underage Provider',
      dateOfBirth: '2015-05-10',
      phone: '-------',
      email: `invalid-${email}`,
      password: 'TestPassword123',
      category: 'Home Services',
      termsAccepted: true,
    });
    assert.equal(invalidProviderDetails.status, 400);
    const registration = await request(app).post('/api/auth/provider/register').send({
      name: 'Onboarding Test Provider',
      dateOfBirth: '1990-05-10',
      phone: '9876500099',
      email,
      password: 'TestPassword123',
      category: 'Home Services',
      termsAccepted: true,
    });
    assert.equal(registration.status, 201);
    assert.equal(registration.body.data.user.role, 'provider');
    assert.equal(registration.body.data.token, undefined);
    assert.match(registration.headers['set-cookie'].join(';'), /HttpOnly/i);
    userId = registration.body.data.user.id;

    const provider = await Provider.findOne({ userId });
    providerId = provider._id;
    assert.equal(provider.verificationStatus, 'not_submitted');
    assert.equal(provider.profileCompletionStatus, 'incomplete');
    assert.equal(provider.isApproved, false);
    assert.equal(provider.isDiscoverable, false);
    const storedUser = await User.findById(userId).select('+password');
    assert.equal(storedUser.role, 'serviceProvider');
    assert.notEqual(storedUser.password, 'TestPassword123');

    const phoneLogin = await request(app).post('/api/auth/provider/login').send({
      identifier: '9876500099',
      password: 'TestPassword123',
    });
    assert.equal(phoneLogin.status, 200);
    assert.equal(phoneLogin.body.data.user.role, 'provider');
    await User.findByIdAndUpdate(userId, { role: 'provider' });
    const legacyProviderLogin = await request(app).post('/api/auth/provider/login').send({
      identifier: '9876500099',
      password: 'TestPassword123',
    });
    assert.equal(legacyProviderLogin.status, 200);
    const legacyProviderProfile = await request(app).get('/api/providers/me/profile')
      .set('Cookie', authCookie(legacyProviderLogin));
    assert.equal(legacyProviderProfile.status, 200);
    await User.findByIdAndUpdate(userId, { role: 'serviceProvider' });
    const wrongRoleLogin = await request(app).post('/api/auth/provider/login').send({
      identifier: 'customer@needhub-api-test.test',
      password: 'TestPassword123',
    });
    assert.equal(wrongRoleLogin.status, 403);

    const profile = await request(app).get('/api/providers/me/profile').set('Cookie', authCookie(registration));
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.categories[0], 'Home Services');
    assert.equal(profile.body.data.userId.address.city, '');
    assert.equal(profile.body.data.privateVerificationDocuments, undefined);
    assert.equal(profile.body.data.verificationDocuments, undefined);
    const publicProviders = await request(app).get('/api/providers?search=Onboarding%20Test%20Provider');
    assert.equal(publicProviders.status, 200);
    assert.equal(publicProviders.body.data.some((item) => String(item._id) === String(providerId)), false);
    const invalidDocument = await request(app).post('/api/providers/verification/documents')
      .set('Cookie', authCookie(registration))
      .field('verificationType', 'aadhaar')
      .attach('documents', Buffer.from('not a PDF'), { filename: 'identity.pdf', contentType: 'application/pdf' });
    assert.equal(invalidDocument.status, 400);

    const customerOnly = await request(app).get('/api/customers/me').set('Cookie', authCookie(registration));
    assert.equal(customerOnly.status, 403);
    const admin = await User.create({
      name: 'Verification Test Admin',
      email: `admin-${Date.now()}@needhub-provider-onboarding-test.test`,
      password: 'TestPassword123',
      role: 'admin',
    });
    adminId = admin._id;
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: admin.email,
      password: 'TestPassword123',
    });
    const notSubmitted = await request(app).patch(`/api/admin/providers/${providerId}/verify`)
      .set('Cookie', authCookie(adminLogin));
    assert.equal(notSubmitted.status, 400);
    await prepareApprovedProvider(userId, 'Home Services', 'Pending');
    const completedProfile = await request(app).put('/api/providers/profile')
      .set('Cookie', authCookie(registration))
      .send({ serviceRadius: 20 });
    assert.equal(completedProfile.status, 200);
    assert.equal(completedProfile.body.data.profileCompletion.percentage, 100);
    assert.equal(completedProfile.body.data.profileCompletionStatus, 'complete');
    const submission = await request(app).post('/api/providers/verification')
      .set('Cookie', authCookie(registration));
    assert.equal(submission.status, 200);
    const approved = await request(app).patch(`/api/admin/providers/${providerId}/verify`)
      .set('Cookie', authCookie(adminLogin));
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.isApproved, true);
    assert.equal(approved.body.data.isDiscoverable, true);
    const createdService = await request(app).post('/api/services')
      .set('Cookie', authCookie(registration))
      .send({
        title: 'Approved provider service',
        description: 'A service published after provider verification.',
        category: 'Home Services',
        price: 250,
        location: 'Bhubaneswar',
      });
    assert.equal(createdService.status, 201);
    serviceId = createdService.body.data._id;
    const visibleProviders = await request(app).get('/api/providers?city=Bhubaneswar');
    assert.equal(visibleProviders.body.data.some((item) => String(item._id) === String(providerId)), true);
    const changedProfile = await request(app).put('/api/providers/profile')
      .set('Cookie', authCookie(registration))
      .send({ serviceRadius: 21 });
    assert.equal(changedProfile.body.data.isDiscoverable, false);
    const resubmission = await request(app).post('/api/providers/verification')
      .set('Cookie', authCookie(registration));
    assert.equal(resubmission.status, 200);
    const rejected = await request(app).patch(`/api/admin/providers/${providerId}/reject`)
      .set('Cookie', authCookie(adminLogin))
      .send({ reason: 'Please clarify the submitted identity documents.' });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.isApproved, false);
    const providerProfile = await request(app).get('/api/providers/me/profile')
      .set('Cookie', authCookie(registration));
    assert.equal(providerProfile.body.data.verificationRejectionReason, 'Please clarify the submitted identity documents.');
    const hiddenAfterRejection = await request(app).get('/api/services?search=Approved%20provider');
    assert.equal(hiddenAfterRejection.body.data.some((item) => item._id === createdService.body.data._id), false);
    const retry = await request(app).post('/api/providers/verification')
      .set('Cookie', authCookie(registration));
    assert.equal(retry.status, 200);
    assert.equal(retry.body.data.verificationStatus, 'Pending');
  } finally {
    if (serviceId) await Service.deleteOne({ _id: serviceId });
    if (providerId) await Provider.deleteOne({ _id: providerId });
    if (userId) await User.deleteOne({ _id: userId });
    if (adminId) await User.deleteOne({ _id: adminId });
  }
});

test('provider service management uses the authenticated provider profile', async () => {
  const email = `provider-${Date.now()}@needhub-service-test.test`;
  const categoryName = `Service Test ${Date.now()}`;
  let userId;
  let providerId;
  let serviceId;
  let categoryId;
  let sampleReviewId;
  try {
    const category = await Category.create({ name: categoryName, description: 'API test category' });
    categoryId = category._id;
    const registration = await request(app).post('/api/auth/provider/register').send(
      providerRegistrationPayload({ name: 'Service API Test Provider', email, category: categoryName }),
    );
    assert.equal(registration.status, 201);
    userId = registration.body.data.user.id;
    const provider = await prepareApprovedProvider(userId, categoryName);
    providerId = provider._id;
    assert.equal(provider.availability, 'Available');
    const profileUpdate = await request(app).put('/api/providers/profile')
      .set('Cookie', authCookie(registration))
      .send({ city: 'Bhubaneswar', district: 'Khordha', availability: 'Available' });
    assert.equal(profileUpdate.status, 200);
    assert.equal(profileUpdate.body.data.availability, 'Available');
    const invalidAvailability = await request(app).put('/api/providers/profile')
      .set('Cookie', authCookie(registration))
      .send({ availability: 'Maybe' });
    assert.equal(invalidAvailability.status, 400);

    const created = await request(app).post('/api/services')
      .set('Cookie', authCookie(registration))
      .send({
        title: 'Provider-owned test service',
        description: 'A service managed by the authenticated provider account.',
        category: categoryName,
        price: 250,
        priceType: 'starting',
        location: 'Bhubaneswar',
        availability: 'Unconfirmed',
        images: ['https://images.example.test/service.jpg'],
      });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.availability, 'Unconfirmed');
    serviceId = created.body.data._id;
    assert.equal(String(created.body.data.providerId), String(providerId));
    const storedService = await Service.findById(serviceId).select('+isSeedData');
    assert.equal(storedService.isSeedData, false);

    const ownedServices = await request(app).get('/api/services/mine')
      .set('Cookie', authCookie(registration));
    assert.equal(ownedServices.body.data.some((item) => item._id === serviceId), true);

    const updated = await request(app).put(`/api/services/${serviceId}`)
      .set('Cookie', authCookie(registration))
      .send({ availability: 'Unavailable' });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.availability, 'Unavailable');
    const publicServices = await request(app).get(`/api/services?category=${encodeURIComponent(categoryName)}&location=Bhubaneswar`);
    assert.equal(publicServices.body.data.some((item) => item._id === serviceId), false);

    const sampleReview = await SampleReview.create({
      providerId,
      rating: 5,
      comment: 'Illustrative sample only; not submitted by a customer.',
      seedKey: `sample-review-test-${Date.now()}`,
      isSeedData: true,
    });
    sampleReviewId = sampleReview._id;
    const normalReviews = await request(app).get(`/api/reviews/provider/${providerId}`);
    assert.equal(normalReviews.body.data.some((review) => review._id === String(sampleReviewId)), false);
    const reviewsWithSamples = await request(app).get(`/api/reviews/provider/${providerId}?includeSamples=true`);
    const visibleSample = reviewsWithSamples.body.data.find((review) => review._id === String(sampleReviewId));
    assert.equal(visibleSample.isSample, true);
    assert.equal(visibleSample.customerId, undefined);
    assert.equal(visibleSample.isSeedData, undefined);
  } finally {
    if (sampleReviewId) await SampleReview.deleteOne({ _id: sampleReviewId });
    if (serviceId) await Service.deleteOne({ _id: serviceId });
    if (providerId) await Provider.deleteOne({ _id: providerId });
    if (userId) await User.deleteOne({ _id: userId });
    if (categoryId) await Category.deleteOne({ _id: categoryId });
  }
});

test('forgot-password does not reveal unknown accounts', async () => {
  const response = await request(app).post('/api/auth/forgot-password').send({
    email: 'unknown@needhub-api-test.test',
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
});

test('customer is denied the admin dashboard', async () => {
  const login = await request(app).post('/api/auth/login').send({
    email: 'customer@needhub-api-test.test',
    password: 'TestPassword123',
  });
  const response = await request(app).get('/api/admin/dashboard')
    .set('Cookie', authCookie(login));
  assert.equal(response.status, 403);
});

test('Odisha marketplace APIs validate locations and persist listings, feedback, and contact messages', async () => {
  const email = `market-${Date.now()}@needhub-api-test.test`;
  const adminEmail = `market-admin-${Date.now()}@needhub-api-test.test`;
  const providerEmail = `market-provider-${Date.now()}@needhub-api-test.test`;
  const contactEmail = `contact-${Date.now()}@example.test`;
  let userId;
  let adminUserId;
  let providerUserId;
  let otherCustomerId;
  let otherProviderUserId;
  let bookingId;
  try {
    const registration = await request(app).post('/api/auth/register').send({
      name: 'Marketplace Test Customer',
      email,
      phone: '9876500002',
      password: 'TestPassword123',
      role: 'customer',
      termsAccepted: true,
    });
    assert.equal(registration.status, 201);
    const cookie = authCookie(registration);
    userId = registration.body.data.user.id;
    await User.findByIdAndUpdate(userId, {
      address: { city: 'Bhubaneswar', district: 'Khordha', state: 'Odisha', pinCode: '751001' },
    });
    const updatedProfile = await request(app).put('/api/users/profile')
      .set('Cookie', cookie)
      .send({ address: { city: 'Cuttack', district: 'Cuttack', state: 'Odisha', pinCode: '753001' } });
    assert.equal(updatedProfile.status, 200);
    assert.equal(updatedProfile.body.data.address.city, 'Cuttack');
    const invalidAddress = await request(app).put('/api/users/profile')
      .set('Cookie', cookie)
      .send({ address: { city: 'Pune', district: 'Pune', state: 'Maharashtra' } });
    assert.equal(invalidAddress.status, 400);

    const providerRegistration = await request(app).post('/api/auth/provider/register').send(
      providerRegistrationPayload({ name: 'Marketplace Test Provider', email: providerEmail }),
    );
    assert.equal(providerRegistration.status, 201);
    providerUserId = providerRegistration.body.data.user.id;
    const unapprovedProvider = await Provider.findOne({ userId: providerUserId });
    const service = await Service.create({
      providerId: unapprovedProvider._id,
      title: 'Electrician service test',
      description: 'Test service for local category search',
      category: 'Home Services',
      price: 500,
      priceType: 'starting',
      location: 'Bhubaneswar',
    });
    const hiddenSearch = await request(app).get('/api/services?search=Home%20Services&location=Bhubaneswar');
    assert.equal(hiddenSearch.body.data.some((item) => item._id === String(service._id)), false);
    const preApprovalBooking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Attempt to book before provider approval',
      location: 'Bhubaneswar',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: '10:00',
    });
    assert.equal(preApprovalBooking.status, 400);
    const provider = await prepareApprovedProvider(providerUserId, 'Home Services');
    const serviceSearch = await request(app).get('/api/services?search=Home%20Services&location=Bhubaneswar');
    assert.equal(serviceSearch.status, 200);
    assert.equal(serviceSearch.body.data.some((item) => item._id === String(service._id)), true);
    const serviceOutsideOdisha = await request(app).get('/api/services?location=Pune');
    assert.equal(serviceOutsideOdisha.status, 400);

    await Service.findByIdAndUpdate(service._id, { availability: 'Unconfirmed' });
    const unconfirmedServiceBooking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Please help with a service that is not yet confirmed',
      location: 'Bhubaneswar',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: '10:00',
    });
    assert.equal(unconfirmedServiceBooking.status, 404);
    await Service.findByIdAndUpdate(service._id, { availability: 'Schedule on request' });

    const booking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Please help with a test repair request',
      location: 'Bhubaneswar',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: '10:00',
    });
    assert.equal(booking.status, 201);
    bookingId = booking.body.data._id;
    assert.equal(booking.body.data.status, 'Requested');
    assert.equal(booking.body.data.statusHistory[0].status, 'Requested');
    const invalidStatusPayload = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', authCookie(providerRegistration))
      .send({ status: 'Completed', extra: 'not allowed' });
    assert.equal(invalidStatusPayload.status, 400);
    const prematureCompletion = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', authCookie(providerRegistration))
      .send({ status: 'Completed' });
    assert.equal(prematureCompletion.status, 400);
    const customerStatusChange = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', cookie)
      .send({ status: 'Accepted' });
    assert.equal(customerStatusChange.status, 403);
    const providerNotifications = await request(app).get('/api/notifications')
      .set('Cookie', authCookie(providerRegistration));
    assert.equal(providerNotifications.status, 200);
    assert.equal(providerNotifications.body.data.items.some((item) => item.bookingId === bookingId && item.type === 'booking.created'), true);

    const unauthenticatedTracking = await request(app).get(`/api/bookings/${bookingId}/tracking`);
    assert.equal(unauthenticatedTracking.status, 401);
    const unauthenticatedMessages = await request(app).get(`/api/chat/${bookingId}/messages`);
    assert.equal(unauthenticatedMessages.status, 401);
    const pendingConversation = await request(app).get(`/api/chat/${bookingId}/messages`).set('Cookie', cookie);
    assert.equal(pendingConversation.status, 403);
    const prematureSharing = await request(app).post(`/api/bookings/${bookingId}/tracking/start`).set('Cookie', authCookie(providerRegistration));
    assert.equal(prematureSharing.status, 400);

    const otherCustomer = await request(app).post('/api/auth/register').send({
      name: 'Unrelated Test Customer',
      email: `unrelated-${Date.now()}@needhub-api-test.test`,
      phone: '9876500091',
      password: 'TestPassword123',
      termsAccepted: true,
    });
    assert.equal(otherCustomer.status, 201);
    otherCustomerId = otherCustomer.body.data.user.id;
    const otherCustomerCookie = authCookie(otherCustomer);
    assert.equal((await request(app).get(`/api/bookings/${bookingId}/tracking`).set('Cookie', otherCustomerCookie)).status, 403);
    const otherProvider = await User.create({
      name: 'Unassigned Test Provider',
      email: `unassigned-${Date.now()}@needhub-api-test.test`,
      role: 'provider',
      password: 'TestPassword123',
    });
    otherProviderUserId = otherProvider._id;
    await Provider.create({ userId: otherProvider._id });
    const otherProviderCookie = `token=${generateToken(otherProvider)}`;
    assert.equal((await request(app).get(`/api/bookings/${bookingId}/tracking`).set('Cookie', otherProviderCookie)).status, 403);
    const wrongProviderTransition = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', otherProviderCookie)
      .send({ status: 'Accepted' });
    assert.equal(wrongProviderTransition.status, 403);

    const accepted = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', authCookie(providerRegistration))
      .send({ status: 'Accepted' });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.data.status, 'Accepted');
    const customerBookings = await request(app).get('/api/bookings/my').set('Cookie', cookie);
    assert.equal(customerBookings.body.data[0].customerId.phone, undefined);
    assert.equal(customerBookings.body.data[0].providerId.userId.phone, undefined);
    const providerBookings = await request(app).get('/api/bookings/my').set('Cookie', authCookie(providerRegistration));
    assert.equal(providerBookings.body.data[0].customerId.phone, undefined);
    const customerNotifications = await request(app).get('/api/notifications').set('Cookie', cookie);
    const acceptanceNotification = customerNotifications.body.data.items.find((item) => item.bookingId === bookingId && item.message.includes('accepted'));
    assert.ok(acceptanceNotification);
    assert.equal(customerNotifications.body.data.unreadCount, 1);
    const crossAccountRead = await request(app).patch(`/api/notifications/${acceptanceNotification._id}/read`)
      .set('Cookie', authCookie(providerRegistration));
    assert.equal(crossAccountRead.status, 404);
    const markedRead = await request(app).patch(`/api/notifications/${acceptanceNotification._id}/read`).set('Cookie', cookie);
    assert.equal(markedRead.status, 200);
    assert.equal(markedRead.body.data.isRead, true);
    assert.equal((await request(app).get('/api/notifications').set('Cookie', cookie)).body.data.unreadCount, 0);

    assert.equal((await request(app).get(`/api/chat/${bookingId}/messages`).set('Cookie', cookie)).status, 200);
    await Message.create({
      bookingId,
      senderId: providerUserId,
      senderRole: 'provider',
      receiverId: userId,
      content: 'Provider message persisted for the booking',
      clientMessageId: 'message-test-001',
    });
    const storedMessages = await request(app).get(`/api/chat/${bookingId}/messages`).set('Cookie', cookie);
    assert.equal(storedMessages.body.data[0].content, 'Provider message persisted for the booking');
    const unreadConversations = await request(app).get('/api/chat/conversations').set('Cookie', cookie);
    assert.equal(unreadConversations.body.data.find((item) => item.bookingId === bookingId).unreadCount, 1);
    const readReceipt = await request(app).post(`/api/chat/${bookingId}/read`).set('Cookie', cookie);
    assert.equal(readReceipt.body.data.count, 1);
    assert.equal((await request(app).get(`/api/chat/${bookingId}/messages`).set('Cookie', otherCustomerCookie)).status, 403);

    const onTheWay = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', authCookie(providerRegistration))
      .send({ status: 'Provider On The Way' });
    assert.equal(onTheWay.body.data.status, 'Provider On The Way');
    assert.equal((await request(app).post(`/api/bookings/${bookingId}/tracking/start`).set('Cookie', otherProviderCookie)).status, 403);
    const sharing = await request(app).post(`/api/bookings/${bookingId}/tracking/start`).set('Cookie', authCookie(providerRegistration));
    assert.equal(sharing.status, 200);
    assert.equal(sharing.body.data.sharing, true);
    assert.equal((await request(app).get(`/api/bookings/${bookingId}/tracking`).set('Cookie', cookie)).body.data.sharing, true);
    const stopped = await request(app).post(`/api/bookings/${bookingId}/tracking/stop`).set('Cookie', authCookie(providerRegistration));
    assert.equal(stopped.status, 200);
    assert.equal((await request(app).get(`/api/bookings/${bookingId}/tracking`).set('Cookie', cookie)).body.data.location, null);
    const arrived = await request(app).patch(`/api/bookings/${bookingId}/arrived`).set('Cookie', authCookie(providerRegistration));
    assert.equal(arrived.status, 200);
    assert.equal(arrived.body.data.status, 'Arrived');
    await request(app).post(`/api/bookings/${bookingId}/tracking/start`).set('Cookie', authCookie(providerRegistration));
    const started = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', authCookie(providerRegistration))
      .send({ status: 'Service Started' });
    assert.equal(started.body.data.status, 'Service Started');
    const completed = await request(app).patch(`/api/bookings/${bookingId}/status`)
      .set('Cookie', authCookie(providerRegistration))
      .send({ status: 'Completed' });
    assert.equal(completed.status, 200);
    assert.deepEqual(completed.body.data.statusHistory.slice(-3).map((item) => item.status), ['Arrived', 'Service Started', 'Completed']);
    assert.equal(await LocationSession.countDocuments({ bookingId }), 0);
    assert.equal((await request(app).get('/api/notifications').set('Cookie', cookie)).body.data.items.some((item) => item.type === 'booking.completed'), true);

    const providerRejectedBooking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Please help with a request the provider will decline',
      location: 'Bhubaneswar',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: '11:00',
    });
    assert.equal(providerRejectedBooking.status, 201);
    const providerRejection = await request(app).patch(`/api/bookings/${providerRejectedBooking.body.data._id}/status`)
      .set('Cookie', authCookie(providerRegistration))
      .send({ status: 'Cancelled' });
    assert.equal(providerRejection.body.data.status, 'Cancelled');
    assert.equal((await request(app).get('/api/notifications').set('Cookie', cookie)).body.data.items.some((item) => (
      item.bookingId === providerRejectedBooking.body.data._id && item.type === 'booking.cancelled'
    )), true);

    const customerCancelledBooking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Please help with a request the customer will cancel',
      location: 'Bhubaneswar',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: '12:00',
    });
    assert.equal(customerCancelledBooking.status, 201);
    const customerCancellation = await request(app).patch(`/api/bookings/${customerCancelledBooking.body.data._id}/cancel`)
      .set('Cookie', cookie);
    assert.equal(customerCancellation.body.data.status, 'Cancelled');
    assert.equal((await request(app).get('/api/notifications').set('Cookie', authCookie(providerRegistration))).body.data.items.some((item) => (
      item.bookingId === customerCancelledBooking.body.data._id && item.type === 'booking.cancelled'
    )), true);
    const markAllRead = await request(app).patch('/api/notifications/read-all').set('Cookie', cookie);
    assert.equal(markAllRead.status, 200);
    assert.equal((await request(app).get('/api/notifications').set('Cookie', cookie)).body.data.unreadCount, 0);

    await Provider.findByIdAndUpdate(provider._id, { availability: 'Unavailable' });
    const unavailableProviderBooking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Please help with a provider who is unavailable',
      location: 'Bhubaneswar',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: '10:00',
    });
    assert.equal(unavailableProviderBooking.status, 400);
    const invalidBooking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Please help with an invalid location request',
      location: 'Pune',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: '10:00',
    });
    assert.equal(invalidBooking.status, 400);
    const invalidTimeBooking = await request(app).post('/api/bookings').set('Cookie', cookie).send({
      serviceId: service._id,
      description: 'Please help with an invalid time request',
      location: 'Bhubaneswar',
      preferredDate: new Date(Date.now() + 86400000).toISOString(),
      preferredTime: 'after lunch',
    });
    assert.equal(invalidTimeBooking.status, 400);

    const locations = await request(app).get('/api/locations/odisha');
    assert.equal(locations.status, 200);
    assert.equal(locations.body.data.state, 'Odisha');
    assert.equal(locations.body.data.cities.find((city) => city.name === 'Bhubaneswar').district, 'Khordha');
    assert.equal(cityRegexes.some((expression) => expression.test('Pune')), false);
    assert.equal(cityRegexes.some((expression) => expression.test('Bhubaneswar, Khordha')), true);

    const payload = {
      title: 'Marketplace test item',
      description: 'A real test listing in Bhubaneswar',
      category: 'Electronics',
      transactionType: 'Sell',
      price: 2500,
      condition: 'Good',
      availability: 'Unconfirmed',
      location: { city: 'Bhubaneswar', district: 'Khordha', state: 'Odisha' },
    };
    const created = await request(app).post('/api/listings').set('Cookie', cookie).send(payload);
    assert.equal(created.status, 201);
    assert.equal(created.body.data.availability, 'Unconfirmed');
    const listingId = created.body.data._id;

    const search = await request(app).get('/api/listings?city=Bhubaneswar&category=Electronics&minPrice=&maxPrice=');
    assert.equal(search.status, 200);
    assert.equal(search.body.data.some((listing) => listing._id === listingId), true);
    assert.equal(search.body.data.find((listing) => listing._id === listingId).availability, 'Unconfirmed');

    const savedListing = await request(app).post(`/api/users/saved-listings/${listingId}`).set('Cookie', cookie);
    assert.equal(savedListing.status, 200);
    const savedListings = await request(app).get('/api/users/saved-listings').set('Cookie', cookie);
    assert.equal(savedListings.body.data.some((listing) => listing._id === listingId), true);
    await request(app).post(`/api/users/saved-listings/${listingId}`).set('Cookie', cookie);
    const savedAfterDuplicate = await request(app).get('/api/users/saved-listings').set('Cookie', cookie);
    assert.equal(savedAfterDuplicate.body.data.filter((listing) => listing._id === listingId).length, 1);
    const invalidSavedListing = await request(app).post('/api/users/saved-listings/not-an-id').set('Cookie', cookie);
    assert.equal(invalidSavedListing.status, 400);

    const invalidListing = await request(app).post('/api/listings').set('Cookie', cookie).send({
      ...payload,
      title: 'Outside service area',
      location: { city: 'Pune', district: 'Pune', state: 'Maharashtra' },
    });
    assert.equal(invalidListing.status, 400);

    const update = await request(app).put(`/api/listings/${listingId}`).set('Cookie', cookie).send({
      ...payload,
      title: 'Updated marketplace test item',
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.data.title, 'Updated marketplace test item');

    const feedback = await request(app).post('/api/feedback').set('Cookie', cookie).send({
      rating: 5,
      category: 'Products',
      message: 'The local listing experience was easy to use.',
    });
    assert.equal(feedback.status, 201);
    assert.equal(feedback.body.data.status, 'Pending');
    const published = await request(app).get('/api/feedback');
    assert.equal(published.body.data.some((review) => review._id === feedback.body.data.id), false);

    const adminUser = await User.create({
      name: 'Marketplace Test Admin',
      email: adminEmail,
      phone: '9876500003',
      password: 'TestPassword123',
      role: 'admin',
    });
    adminUserId = adminUser._id;
    const adminLogin = await request(app).post('/api/auth/login').send({ email: adminEmail, password: 'TestPassword123' });
    const adminCookie = authCookie(adminLogin);
    assert.equal((await request(app).get('/api/admin/bookings').set('Cookie', cookie)).status, 403);
    const storedBookingDate = (await Booking.findById(bookingId)).preferredDate.toISOString().slice(0, 10);
    const filteredBookings = await request(app).get('/api/admin/bookings').query({
      status: 'Completed',
      from: storedBookingDate,
      to: storedBookingDate,
      category: 'Home Services',
      customer: email,
      provider: providerEmail,
    }).set('Cookie', adminCookie);
    assert.equal(filteredBookings.status, 200);
    assert.equal(filteredBookings.body.data.length, 1);
    assert.equal(String(filteredBookings.body.data[0]._id), bookingId);
    assert.equal((await request(app).get('/api/admin/bookings?status=Unknown').set('Cookie', adminCookie)).status, 400);
    const adminSavedListings = await request(app).get('/api/users/saved-listings').set('Cookie', adminCookie);
    assert.equal(adminSavedListings.status, 403);
    const pendingFeedback = await request(app).get('/api/feedback/admin/pending').set('Cookie', adminCookie);
    assert.equal(pendingFeedback.body.data.some((review) => review._id === feedback.body.data.id), true);
    const moderation = await request(app).patch(`/api/feedback/admin/${feedback.body.data.id}/status`)
      .set('Cookie', adminCookie)
      .send({ status: 'Published' });
    assert.equal(moderation.status, 200);
    const publishedAfterReview = await request(app).get('/api/feedback');
    assert.equal(publishedAfterReview.body.data.some((review) => review._id === feedback.body.data.id), true);

    const invalidFeedback = await request(app).post('/api/feedback').set('Cookie', cookie).send({
      rating: 6,
      category: 'Products',
      message: 'This rating is outside the allowed range.',
    });
    assert.equal(invalidFeedback.status, 400);

    const invalidContact = await request(app).post('/api/contact').send({
      name: 'Marketplace Tester',
      email: 'not-an-email',
      subject: 'Test enquiry',
      message: 'This is a sufficiently long test message.',
    });
    assert.equal(invalidContact.status, 400);
    const contact = await request(app).post('/api/contact').send({
      name: 'Marketplace Tester',
      email: contactEmail,
      subject: 'Test enquiry',
      message: 'This is a sufficiently long test message.',
    });
    assert.equal(contact.status, 201);
    assert.equal((await request(app).get('/api/contact/admin').set('Cookie', cookie)).status, 403);
    const adminMessages = await request(app).get('/api/contact/admin').set('Cookie', adminCookie);
    assert.equal(adminMessages.body.data.some((message) => message.email === contactEmail), true);

    const removed = await request(app).delete(`/api/listings/${listingId}`).set('Cookie', cookie);
    assert.equal(removed.status, 200);
    assert.equal((await request(app).get(`/api/listings/${listingId}`)).status, 404);
    const savedAfterListingRemoval = await request(app).get('/api/users/saved-listings').set('Cookie', cookie);
    assert.equal(savedAfterListingRemoval.body.data.some((listing) => listing._id === listingId), false);
    const unsaved = await request(app).delete(`/api/users/saved-listings/${listingId}`).set('Cookie', cookie);
    assert.equal(unsaved.status, 200);
  } finally {
    if (userId) {
      await Promise.all([
        Notification.deleteMany({ userId }),
        Listing.deleteMany({ ownerId: userId }),
        Feedback.deleteMany({ userId }),
        Booking.deleteMany({ customerId: userId }),
        User.deleteOne({ _id: userId }),
      ]);
    }
    if (bookingId) {
      await Promise.all([
        Message.deleteMany({ bookingId }),
        LocationSession.deleteMany({ bookingId }),
      ]);
    }
    if (otherCustomerId) {
      await Customer.deleteOne({ userId: otherCustomerId });
      await User.deleteOne({ _id: otherCustomerId });
    }
    if (otherProviderUserId) {
      await Provider.deleteOne({ userId: otherProviderUserId });
      await User.deleteOne({ _id: otherProviderUserId });
    }
    if (adminUserId) await User.deleteOne({ _id: adminUserId });
    if (providerUserId) {
      const provider = await Provider.findOne({ userId: providerUserId });
      if (provider) {
        await Notification.deleteMany({ userId: providerUserId });
        await Service.deleteMany({ providerId: provider._id });
      }
      await Provider.deleteOne({ userId: providerUserId });
      await User.deleteOne({ _id: providerUserId });
    }
    await ContactMessage.deleteOne({ email: contactEmail });
  }
});

test('Socket.IO authenticates users and restricts persistent chat and live location to booking participants', async () => {
  const suffix = Date.now();
  const customer = await User.create({
    name: 'Socket Test Customer',
    email: `socket-customer-${suffix}@needhub-api-test.test`,
    role: 'customer',
  });
  const providerUser = await User.create({
    name: 'Socket Test Provider',
    email: `socket-provider-${suffix}@needhub-api-test.test`,
    role: 'serviceProvider',
  });
  const otherCustomer = await User.create({
    name: 'Socket Unrelated Customer',
    email: `socket-other-${suffix}@needhub-api-test.test`,
    role: 'customer',
  });
  const provider = await Provider.create({ userId: providerUser._id });
  const booking = await Booking.create({
    customerId: customer._id,
    providerId: provider._id,
    serviceId: new mongoose.Types.ObjectId(),
    description: 'Socket integration test booking',
    location: 'Bhubaneswar',
    preferredDate: new Date(Date.now() + 86400000),
    preferredTime: '10:00',
    status: 'Confirmed',
  });
  let server;
  let ioServer;
  const clients = [];

  try {
    server = http.createServer(app);
    ioServer = initializeSocket(server, app);
    await new Promise((resolve) => server.listen(0, resolve));
    const address = server.address();
    const connect = (user) => new Promise((resolve, reject) => {
      const socket = connectSocket(`http://127.0.0.1:${address.port}`, {
        autoConnect: false,
        transports: ['websocket'],
        extraHeaders: { Cookie: `token=${generateToken(user)}` },
      });
      clients.push(socket);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
      socket.connect();
    });

    const unauthenticated = connectSocket(`http://127.0.0.1:${address.port}`, {
      autoConnect: false,
      transports: ['websocket'],
    });
    clients.push(unauthenticated);
    const authenticationError = waitForSocketEvent(unauthenticated, 'connect_error');
    unauthenticated.connect();
    assert.match((await authenticationError).message, /Authentication required/);

    const customerSocket = await connect(customer);
    const providerSocket = await connect(providerUser);
    const otherSocket = await connect(otherCustomer);
    let notificationDeliveries = 0;
    const countNotification = () => { notificationDeliveries += 1; };
    customerSocket.on('notification:new', countNotification);
    const notificationDelivery = waitForSocketEvent(customerSocket, 'notification:new');
    const notificationInput = {
      userId: customer._id,
      booking,
      eventKey: `booking:${booking._id}:test-notification`,
      type: 'booking.status',
      title: 'Booking updated',
      message: 'A test booking notification was delivered.',
    };
    const persistedNotification = await createBookingNotification(app, notificationInput);
    assert.ok(persistedNotification);
    assert.equal((await notificationDelivery).title, 'Booking updated');
    assert.equal(await createBookingNotification(app, notificationInput), null);
    await new Promise((resolve) => setTimeout(resolve, 30));
    customerSocket.off('notification:new', countNotification);
    assert.equal(notificationDeliveries, 1);
    assert.equal(await Notification.countDocuments({ userId: customer._id, eventKey: notificationInput.eventKey }), 1);
    const notificationHistory = await request(app).get('/api/notifications')
      .set('Cookie', `token=${generateToken(customer)}`);
    assert.equal(notificationHistory.body.data.items.some((item) => item._id === String(persistedNotification._id)), true);
    const notificationRead = await request(app).patch(`/api/notifications/${persistedNotification._id}/read`)
      .set('Cookie', `token=${generateToken(customer)}`);
    assert.equal(notificationRead.body.data.isRead, true);

    const deniedRoom = await emitWithAck(otherSocket, 'booking:join', String(booking._id));
    assert.equal(deniedRoom.success, false);
    assert.equal((await emitWithAck(customerSocket, 'booking:join', String(booking._id))).success, true);
    assert.equal((await emitWithAck(providerSocket, 'booking:join', String(booking._id))).success, true);

    let deliveredMessages = 0;
    providerSocket.on('message:new', () => { deliveredMessages += 1; });
    const firstDelivery = waitForSocketEvent(providerSocket, 'message:new');
    const message = {
      bookingId: String(booking._id),
      content: 'Hello from the customer',
      clientMessageId: 'socket-message-0001',
    };
    const sent = await emitWithAck(customerSocket, 'message:send', message);
    assert.equal(sent.success, true);
    assert.equal((await firstDelivery).content, message.content);
    const duplicate = await emitWithAck(customerSocket, 'message:send', message);
    assert.equal(duplicate.success, true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(deliveredMessages, 1);
    assert.equal(await Message.countDocuments({ bookingId: booking._id }), 1);
    const oversized = await emitWithAck(customerSocket, 'message:send', {
      ...message,
      clientMessageId: 'socket-message-0002',
      content: 'x'.repeat(2001),
    });
    assert.equal(oversized.success, false);
    for (let index = 1; index <= 6; index += 1) {
      const rateLimitedMessage = await emitWithAck(customerSocket, 'message:send', {
        ...message,
        clientMessageId: `rate-message-${String(index).padStart(4, '0')}`,
        content: `Rate limit test ${index}`,
      });
      assert.equal(rateLimitedMessage.success, true);
    }
    const rateLimited = await emitWithAck(customerSocket, 'message:send', {
      ...message,
      clientMessageId: 'rate-message-0007',
      content: 'This message exceeds the per-user rate limit',
    });
    assert.equal(rateLimited.success, false);

    const receipt = waitForSocketEvent(customerSocket, 'messages:read');
    assert.equal((await emitWithAck(providerSocket, 'messages:mark-read', String(booking._id))).count, 7);
    await receipt;
    assert.ok((await Message.findOne({ bookingId: booking._id })).readAt);

    await Booking.findByIdAndUpdate(booking._id, { status: 'In Progress' });
    await LocationSession.create({
      bookingId: booking._id,
      customerId: customer._id,
      providerId: provider._id,
      sharing: true,
      latestLocation: { latitude: 20.2961, longitude: 85.8245, accuracy: 10, updatedAt: new Date() },
    });
    assert.equal((await emitWithAck(providerSocket, 'tracking:watch', String(booking._id))).success, true);
    const invalidLocation = await emitWithAck(providerSocket, 'tracking:location', {
      bookingId: String(booking._id),
      latitude: 91,
      longitude: 85.8245,
      accuracy: 10,
    });
    assert.equal(invalidLocation.success, false);
    const locationEvent = waitForSocketEvent(customerSocket, 'tracking:location');
    const locationUpdate = await emitWithAck(providerSocket, 'tracking:location', {
      bookingId: String(booking._id),
      latitude: 20.3001,
      longitude: 85.8301,
      accuracy: 12,
    });
    assert.equal(locationUpdate.success, true);
    assert.equal((await locationEvent).location.latitude, 20.3001);
    const storedLocation = await LocationSession.findOne({ bookingId: booking._id });
    assert.equal(storedLocation.latestLocation.longitude, 85.8301);
    assert.equal((await emitWithAck(otherSocket, 'tracking:location', {
      bookingId: String(booking._id),
      latitude: 20.3,
      longitude: 85.83,
      accuracy: 10,
    })).success, false);
  } finally {
    clients.forEach((socket) => socket.disconnect());
    if (ioServer) await new Promise((resolve) => ioServer.close(resolve));
    else if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await Promise.all([
      Message.deleteMany({ bookingId: booking._id }),
      Notification.deleteMany({ bookingId: booking._id }),
      LocationSession.deleteMany({ bookingId: booking._id }),
      Booking.deleteOne({ _id: booking._id }),
      Provider.deleteOne({ _id: provider._id }),
      User.deleteMany({ _id: { $in: [customer._id, providerUser._id, otherCustomer._id] } }),
    ]);
  }
});
