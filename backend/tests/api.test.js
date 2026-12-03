process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_for_needhub_api';
process.env.JWT_EXPIRES_IN = '1h';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/needhub_test';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Listing = require('../src/models/Listing');
const Feedback = require('../src/models/Feedback');
const ContactMessage = require('../src/models/ContactMessage');
const Provider = require('../src/models/Provider');
const Service = require('../src/models/Service');
const SampleReview = require('../src/models/SampleReview');
const Booking = require('../src/models/Booking');
const Category = require('../src/models/Category');
const { cityRegexes } = require('../src/data/odishaLocations');
const authCookie = (response) => response.headers['set-cookie']
  .find((cookie) => cookie.startsWith('token='))
  .split(';')[0];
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

test.before(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await User.deleteMany({ email: /@needhub-api-test\.test$/ });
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

test('provider registration creates a separate professional profile and requires admin verification', async () => {
  const email = `onboarding-${Date.now()}@needhub-provider-onboarding-test.test`;
  let userId;
  let providerId;
  let adminId;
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
    const registration = await request(app).post('/api/auth/provider/register').send({
      name: 'Onboarding Test Provider',
      dateOfBirth: '1990-05-10',
      phone: '9876500099',
      email,
      password: 'TestPassword123',
      address: {
        street: '22 Test Road',
        locality: 'Central Area',
        city: 'Cuttack',
        district: 'Cuttack',
        state: 'Odisha',
        pinCode: '753001',
      },
      category: 'Home Services',
      subcategory: 'Electrical',
      skills: ['wiring', 'repairs'],
      experience: 4,
      workDescription: 'Residential electrical installation and repair work.',
      city: 'Bhubaneswar',
      district: 'Khordha',
      serviceRadius: 20,
      pricing: {
        visitingCharges: 100,
        hourlyCharges: 250,
        dailyCharges: 1200,
        emergencyCharges: 500,
        customServiceCharges: [{ name: 'Inspection', amount: 150 }],
      },
      termsAccepted: true,
    });
    assert.equal(registration.status, 201);
    assert.equal(registration.body.data.user.role, 'provider');
    assert.equal(registration.body.data.token, undefined);
    assert.match(registration.headers['set-cookie'].join(';'), /HttpOnly/i);
    userId = registration.body.data.user.id;

    const provider = await Provider.findOne({ userId });
    providerId = provider._id;
    assert.equal(provider.verificationStatus, 'Pending');
    assert.equal(provider.detailedVerificationRequired, true);
    assert.equal(provider.pricing.customServiceCharges[0].name, 'Inspection');

    const phoneLogin = await request(app).post('/api/auth/provider/login').send({
      identifier: '9876500099',
      password: 'TestPassword123',
    });
    assert.equal(phoneLogin.status, 200);
    assert.equal(phoneLogin.body.data.user.role, 'provider');
    const wrongRoleLogin = await request(app).post('/api/auth/provider/login').send({
      identifier: 'customer@needhub-api-test.test',
      password: 'TestPassword123',
    });
    assert.equal(wrongRoleLogin.status, 403);

    const profile = await request(app).get('/api/providers/me/profile').set('Cookie', authCookie(registration));
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.city, 'Bhubaneswar');
    assert.equal(profile.body.data.userId.address.city, 'Cuttack');
    assert.equal(profile.body.data.privateVerificationDocuments, undefined);
    assert.equal(profile.body.data.verificationDocuments, undefined);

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
    const missingIdentityDocuments = await request(app).patch(`/api/admin/providers/${providerId}/verify`)
      .set('Cookie', authCookie(adminLogin));
    assert.equal(missingIdentityDocuments.status, 400);
  } finally {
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
    const registration = await request(app).post('/api/auth/provider/register').send(
      providerRegistrationPayload({ name: 'Service API Test Provider', email, category: categoryName }),
    );
    assert.equal(registration.status, 201);
    userId = registration.body.data.user.id;
    const provider = await Provider.findOne({ userId });
    providerId = provider._id;
    provider.verificationStatus = 'Verified';
    provider.city = 'Bhubaneswar';
    provider.district = 'Khordha';
    await provider.save();
    assert.equal(provider.availability, 'Unconfirmed');
    const profileUpdate = await request(app).put('/api/providers/profile')
      .set('Cookie', authCookie(registration))
      .send({ city: 'Bhubaneswar', district: 'Khordha', availability: 'Available' });
    assert.equal(profileUpdate.status, 200);
    assert.equal(profileUpdate.body.data.availability, 'Available');
    const invalidAvailability = await request(app).put('/api/providers/profile')
      .set('Cookie', authCookie(registration))
      .send({ availability: 'Maybe' });
    assert.equal(invalidAvailability.status, 400);
    await Provider.findByIdAndUpdate(providerId, { verificationStatus: 'Verified' });
    const category = await Category.create({ name: categoryName, description: 'API test category' });
    categoryId = category._id;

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
    const provider = await Provider.findOneAndUpdate(
      { userId: providerUserId },
      { city: 'Bhubaneswar', district: 'Khordha', categories: ['Home Services'], verificationStatus: 'Verified', availability: 'Available' },
      { returnDocument: 'after' },
    );
    const service = await Service.create({
      providerId: provider._id,
      title: 'Electrician service test',
      description: 'Test service for local category search',
      category: 'Home Services',
      price: 500,
      priceType: 'starting',
      location: 'Bhubaneswar',
    });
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
        Listing.deleteMany({ ownerId: userId }),
        Feedback.deleteMany({ userId }),
        Booking.deleteMany({ customerId: userId }),
        User.deleteOne({ _id: userId }),
      ]);
    }
    if (adminUserId) await User.deleteOne({ _id: adminUserId });
    if (providerUserId) {
      const provider = await Provider.findOne({ userId: providerUserId });
      if (provider) await Service.deleteMany({ providerId: provider._id });
      await Provider.deleteOne({ userId: providerUserId });
      await User.deleteOne({ _id: providerUserId });
    }
    await ContactMessage.deleteOne({ email: contactEmail });
  }
});
