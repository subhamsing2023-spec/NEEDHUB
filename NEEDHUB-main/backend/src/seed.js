require('dotenv').config();
const { randomBytes } = require('crypto');
const connectDB = require('./config/db');
const mongoose = require('mongoose');
const User = require('./models/User');
const Provider = require('./models/Provider');
const Service = require('./models/Service');
const SampleReview = require('./models/SampleReview');
const Listing = require('./models/Listing');
const Category = require('./models/Category');
const { findCity } = require('./data/odishaLocations');

const productOwners = [
  { name: 'Saanvi Mishra', email: 'saanvi.marketplace@seed.needhub.invalid', phone: '9000000001', profileImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&h=240&fit=crop&crop=faces' },
  { name: 'Ananya Das', email: 'ananya.marketplace@seed.needhub.invalid', phone: '9000000002', profileImage: 'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=240&h=240&fit=crop&crop=faces' },
  { name: 'Aditya Patnaik', email: 'aditya.marketplace@seed.needhub.invalid', phone: '9000000003', profileImage: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=240&h=240&fit=crop&crop=faces' },
  { name: 'Ritika Mohanty', email: 'ritika.marketplace@seed.needhub.invalid', phone: '9000000004', profileImage: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=240&h=240&fit=crop&crop=faces' },
  { name: 'Debasish Sahu', email: 'debasish.marketplace@seed.needhub.invalid', phone: '9000000005', profileImage: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=240&h=240&fit=crop&crop=faces' },
];

const products = [
  { key: 'electronics-laptop', title: 'Lenovo ThinkPad E14, 16 GB RAM', category: 'Electronics', transactionType: 'Sell', price: 38500, condition: 'Good', city: 'Bhubaneswar', district: 'Khordha', locality: 'Saheed Nagar', owner: 0, image: 'photo-1496181133206-80ce9b88a853', description: 'Business laptop in good working condition with a responsive keyboard, charger and a fresh system installation.' },
  { key: 'electronics-camera', title: 'Canon EOS 1500D with 18–55 mm lens', category: 'Electronics', transactionType: 'Rent', price: 900, condition: 'Good', city: 'Cuttack', district: 'Cuttack', locality: 'College Square', owner: 1, image: 'photo-1516035069371-29a1b244cc32', description: 'Entry-level DSLR with kit lens, battery and carry pouch. Rental price is per day; collection details can be agreed locally.' },
  { key: 'furniture-sofa', title: 'Three-seat teak-finish sofa', category: 'Furniture', transactionType: 'Sell', price: 14800, condition: 'Good', city: 'Puri', district: 'Puri', locality: 'Baliapanda', owner: 2, image: 'photo-1555041469-a586c61ea9bc', description: 'Comfortable three-seat sofa with sturdy wooden legs and removable, clean cushions. Pickup from the listed locality.' },
  { key: 'furniture-desk', title: 'Solid wood study desk with drawers', category: 'Furniture', transactionType: 'Sell', price: 6200, condition: 'Like new', city: 'Sambalpur', district: 'Sambalpur', locality: 'Ainthapali', owner: 3, image: 'photo-1497366754035-f200968a6e72', description: 'Compact solid-wood desk with two drawers, suitable for a home office or student study space.' },
  { key: 'appliances-washer', title: '7 kg front-load washing machine', category: 'Home Appliances', transactionType: 'Sell', price: 16200, condition: 'Good', city: 'Khordha', district: 'Khordha', locality: 'Khordha town', owner: 4, image: 'photo-1626806787461-102c1bfaaea1', description: 'Energy-efficient front-load washer, fully working and recently cleaned. Buyer can inspect before collection.' },
  { key: 'appliances-fridge', title: '265 L double-door refrigerator', category: 'Home Appliances', transactionType: 'Rent', price: 1800, condition: 'Good', city: 'Bhubaneswar', district: 'Khordha', locality: 'Patia', owner: 0, image: 'photo-1571175443880-49e1d25b2bc5', description: 'Clean, working double-door refrigerator for short-term household use. Rental amount is per month.' },
  { key: 'vehicles-scooter', title: 'Honda Activa 6G, 2021', category: 'Vehicles', transactionType: 'Sell', price: 58500, condition: 'Good', city: 'Cuttack', district: 'Cuttack', locality: 'Mangalabag', owner: 1, image: 'photo-1558981806-ec527fa84c39', description: 'Well-maintained scooter with valid documents available for inspection. Please verify vehicle history and paperwork before purchase.' },
  { key: 'vehicles-bicycle', title: 'Hybrid city bicycle, 21-speed', category: 'Vehicles', transactionType: 'Rent', price: 250, condition: 'Good', city: 'Puri', district: 'Puri', locality: 'Grand Road', owner: 2, image: 'photo-1485965120184-e220f721d03e', description: 'Comfortable city bicycle offered for local rides. Rental price is per day; availability must be confirmed with the owner.' },
  { key: 'books-engineering', title: 'Engineering mathematics reference set', category: 'Books', transactionType: 'Sell', price: 950, condition: 'Good', city: 'Berhampur', district: 'Ganjam', locality: 'Gandhinagar', owner: 3, image: 'photo-1544947950-fa07a98d237f', description: 'A set of commonly used engineering mathematics reference books with clear pages and light shelf wear.' },
  { key: 'books-school', title: 'Class 9 and 10 science study guides', category: 'Books', transactionType: 'Sell', price: 420, condition: 'Like new', city: 'Balasore', district: 'Balasore', locality: 'FM College Road', owner: 4, image: 'photo-1507842217343-583bb7270b66', description: 'School science guides in clean condition, useful for revision and practice alongside the current syllabus.' },
  { key: 'fashion-saree', title: 'Handwoven Sambalpuri cotton saree', category: 'Fashion', transactionType: 'Sell', price: 2800, condition: 'Like new', city: 'Sambalpur', district: 'Sambalpur', locality: 'Khetrajpur', owner: 0, image: 'photo-1610030469983-98e550d6193c', description: 'Traditional handwoven cotton saree in a red-and-black ikat pattern. Stored carefully and worn once.' },
  { key: 'fashion-kurta', title: 'Men’s cotton kurta set, size L', category: 'Fashion', transactionType: 'Sell', price: 850, condition: 'New', city: 'Bhubaneswar', district: 'Khordha', locality: 'Jayadev Vihar', owner: 1, image: 'photo-1598033129183-c4f50c736f10', description: 'Lightweight cotton kurta set in size L, suitable for festive and everyday wear. Unused with tags.' },
  { key: 'sports-cricket', title: 'Kashmir willow cricket bat, size SH', category: 'Sports Equipment', transactionType: 'Sell', price: 2100, condition: 'Good', city: 'Cuttack', district: 'Cuttack', locality: 'Bidyadharpur', owner: 2, image: 'photo-1531415074968-036ba1b575da', description: 'Short-handle Kashmir willow bat with grip and protective toe guard. Suitable for practice and club cricket.' },
  { key: 'sports-treadmill', title: 'Foldable manual treadmill', category: 'Sports Equipment', transactionType: 'Rent', price: 1200, condition: 'Good', city: 'Rourkela', district: 'Sundargarh', locality: 'Civil Township', owner: 3, image: 'photo-1576678927484-cc907957088c', description: 'Space-saving foldable treadmill for home workouts. Rental amount is per month; inspect and confirm condition before use.' },
  { key: 'tools-drill', title: 'Cordless drill-driver with two batteries', category: 'Tools & Equipment', transactionType: 'Rent', price: 350, condition: 'Good', city: 'Khordha', district: 'Khordha', locality: 'Jatni', owner: 4, image: 'photo-1504148455328-c376907d081c', description: 'Cordless drill-driver with two batteries and a small bit set. Rental price is per day; return condition to be agreed.' },
  { key: 'tools-ladder', title: 'Six-foot aluminium step ladder', category: 'Tools & Equipment', transactionType: 'Sell', price: 1450, condition: 'Good', city: 'Puri', district: 'Puri', locality: 'Town Centre', owner: 0, image: 'photo-1581578731548-c64695cc6952', description: 'Lightweight, stable six-foot step ladder for household maintenance and painting jobs.' },
  { key: 'other-keyboard', title: '61-key electronic keyboard with stand', category: 'Other Items', transactionType: 'Sell', price: 5400, condition: 'Good', city: 'Bhubaneswar', district: 'Khordha', locality: 'Nayapalli', owner: 1, image: 'photo-1520523839897-bd0b52f945a0', description: 'Full-size 61-key electronic keyboard with power adapter and folding stand. All keys and basic functions working.' },
  { key: 'other-garden', title: 'Home gardening starter tool set', category: 'Other Items', transactionType: 'Sell', price: 680, condition: 'New', city: 'Cuttack', district: 'Cuttack', locality: ' CDA Sector 6', owner: 2, image: 'photo-1416879595882-3373a0480b5b', description: 'New set of hand trowel, cultivator, pruning shears and gloves for balcony and home gardens.' },
];

const serviceProviders = [
  { key: 'electrician', category: 'Electrician', name: 'Prakash Behera', city: 'Bhubaneswar', district: 'Khordha', experience: 8, skills: ['Wiring checks', 'Switch and socket repair', 'Lighting installation'], areas: ['Bhubaneswar', 'Khordha', 'Jatni'], bio: 'Residential electrical maintenance and small installations, with clear estimates before work begins.', title: 'Home electrical repair', description: 'Inspection and repair of switches, sockets, lights and common household wiring issues.', price: 450, priceType: 'starting', image: 'photo-1500648767791-00dcc994a43e', portfolio: ['photo-1621905251918-48416bd8575a', 'photo-1621905252507-b35492cc74b4'] },
  { key: 'plumber', category: 'Plumber', name: 'Madhab Nayak', city: 'Cuttack', district: 'Cuttack', experience: 10, skills: ['Leak detection', 'Tap and fixture repair', 'Drain clearing'], areas: ['Cuttack', 'Athagarh'], bio: 'Home plumbing maintenance for kitchens and bathrooms, including leak diagnosis and fixture replacement.', title: 'Plumbing and leak repair', description: 'Help with dripping taps, visible pipe leaks, blocked drains and replacement of standard fixtures.', price: 350, priceType: 'starting', image: 'photo-1506794778202-cad84cf45f1d', portfolio: ['photo-1607472586893-edb57bdc0e39', 'photo-1600566753086-00f18fb6b3ea'] },
  { key: 'ac-repair', category: 'AC Repair', name: 'Sushree Mohapatra', city: 'Puri', district: 'Puri', experience: 6, skills: ['Split AC servicing', 'Filter cleaning', 'Cooling checks'], areas: ['Puri', 'Brahmagiri'], bio: 'Air-conditioner cleaning and basic servicing for homes and small offices. Repair scope is confirmed after inspection.', title: 'AC cleaning and servicing', description: 'Seasonal split-AC cleaning, filter care and basic cooling checks; parts and major repairs quoted separately.', price: 650, priceType: 'starting', image: 'photo-1534528741775-53994a69daeb', portfolio: ['photo-1631545806609-4b54a30a7d99', 'photo-1621905251918-48416bd8575a'] },
  { key: 'home-cleaning', category: 'Home Cleaning', name: 'Lopamudra Jena', city: 'Bhubaneswar', district: 'Khordha', experience: 5, skills: ['Kitchen cleaning', 'Bathroom cleaning', 'Move-in cleaning'], areas: ['Bhubaneswar', 'Khordha'], bio: 'Careful home cleaning for apartments and independent houses, with room and task details agreed in advance.', title: 'Home cleaning support', description: 'A custom cleaning visit for kitchens, bathrooms and living areas using household-safe methods.', price: 700, priceType: 'starting', image: 'photo-1524504388940-b1c1722653e1', portfolio: ['photo-1581578731548-c64695cc6952', 'photo-1600585154340-be6161a56a0c'] },
  { key: 'carpenter', category: 'Carpenter', name: 'Ranjit Suna', city: 'Sambalpur', district: 'Sambalpur', experience: 12, skills: ['Furniture repair', 'Door alignment', 'Shelf fitting'], areas: ['Sambalpur', 'Burla'], bio: 'Furniture repairs and small carpentry jobs, with measurements and material requirements discussed before scheduling.', title: 'Furniture repair and fitting', description: 'Repair of hinges, drawers and furniture joints, plus installation of shelves and basic fittings.', price: 500, priceType: 'starting', image: 'photo-1507003211169-0a1dd7228f2d', portfolio: ['photo-1530124566582-a618bc2615dc', 'photo-1600585154340-be6161a56a0c'] },
  { key: 'painter', category: 'Painter', name: 'Bijay Kumar Sethi', city: 'Berhampur', district: 'Ganjam', experience: 9, skills: ['Interior painting', 'Wall preparation', 'Touch-ups'], areas: ['Berhampur', 'Gopalpur', 'Chhatrapur'], bio: 'Interior painting and wall touch-ups for small residential projects. Materials and room measurements are agreed before quoting.', title: 'Interior wall painting', description: 'Wall preparation and painting for rooms and small homes, with colour and material estimate confirmed first.', price: 18, priceType: 'starting', image: 'photo-1506794778202-cad84cf45f1d', portfolio: ['photo-1562259949-e8e7689d7828', 'photo-1595814433015-e6f5ce69614e'] },
  { key: 'ro-repair', category: 'RO Repair', name: 'Sanjay Rout', city: 'Bhubaneswar', district: 'Khordha', experience: 7, skills: ['Filter replacement', 'Water-flow checks', 'Routine servicing'], areas: ['Bhubaneswar', 'Jatni', 'Khordha'], bio: 'Routine maintenance for household water purifiers. Replacement parts and service requirements are confirmed after inspection.', title: 'RO purifier maintenance', description: 'Routine filter inspection, cleaning and replacement recommendations for common domestic RO units.', price: 399, priceType: 'starting', image: 'photo-1500648767791-00dcc994a43e', portfolio: ['photo-1581091226825-a6a2a5aee158', 'photo-1581092160562-40aa08e78837'] },
  { key: 'appliance-repair', category: 'Appliance Repair', name: 'Pratima Sahoo', city: 'Cuttack', district: 'Cuttack', experience: 8, skills: ['Washer checks', 'Refrigerator diagnosis', 'Small appliance repair'], areas: ['Cuttack', 'Choudwar'], bio: 'Initial diagnosis and maintenance for common home appliances, with repair options shared before parts are replaced.', title: 'Home appliance inspection', description: 'Troubleshooting for washing machines, refrigerators and small household appliances; major repairs are quoted separately.', price: 450, priceType: 'starting', image: 'photo-1534528741775-53994a69daeb', portfolio: ['photo-1626806787461-102c1bfaaea1', 'photo-1571175443880-49e1d25b2bc5'] },
  { key: 'pest-control', category: 'Pest Control', name: 'Subrat Pradhan', city: 'Rourkela', district: 'Sundargarh', experience: 6, skills: ['Inspection', 'Household pest treatment', 'Preventive guidance'], areas: ['Rourkela', 'Sundargarh'], bio: 'Household pest inspection and treatment planning with clear discussion of products, preparation and safety steps.', title: 'Household pest inspection', description: 'An initial inspection and treatment estimate for common household pests. Service scope and safety instructions are confirmed first.', price: 800, priceType: 'starting', image: 'photo-1507003211169-0a1dd7228f2d', portfolio: ['photo-1581578731548-c64695cc6952', 'photo-1600585154340-be6161a56a0c'] },
  { key: 'computer-repair', category: 'Computer Repair', name: 'Amit Kumar Das', city: 'Puri', district: 'Puri', experience: 5, skills: ['Laptop troubleshooting', 'OS setup', 'Hardware upgrades'], areas: ['Puri', 'Konark'], bio: 'Basic laptop and desktop troubleshooting, setup and upgrade guidance. Data backup and repair approval stay with the device owner.', title: 'Computer setup and troubleshooting', description: 'Help with software setup, performance checks and common laptop issues after discussing the symptoms.', price: 500, priceType: 'starting', image: 'photo-1500648767791-00dcc994a43e', portfolio: ['photo-1496181133206-80ce9b88a853', 'photo-1519389950473-47ba0277781c'] },
];

async function ensureSeedUser(details, role) {
  let user = await User.findOne({ email: details.email }).select('+isSeedData');
  if (user) {
    if (!user.isSeedData) throw new Error(`Seed identity conflicts with an existing account: ${details.email}`);
    return user;
  }
  user = await User.create({
    ...details,
    role,
    password: randomBytes(32).toString('hex'),
    isSeedData: true,
  });
  return user;
}

async function ensureProvider(user, details) {
  return Provider.findOneAndUpdate(
    { userId: user._id },
    {
      $set: {
        ...details,
        userId: user._id,
        isSeedData: true,
        verificationStatus: 'Pending',
        availability: 'Unconfirmed',
        rating: 0,
        totalReviews: 0,
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true },
  );
}

async function ensureCategory(category) {
  await Category.findOneAndUpdate(
    { name: category.name },
    { $setOnInsert: category },
    { upsert: true, setDefaultsOnInsert: true },
  );
}

async function seed() {
  await connectDB();
  try {
    for (const category of [
      { name: 'Home Services', description: 'Local maintenance and household help.', icon: 'Home' },
      { name: 'Education', description: 'Tutoring and learning support.', icon: 'BookOpen' },
      { name: 'Vehicle Services', description: 'Local vehicle maintenance and care.', icon: 'Car' },
      ...serviceProviders.map((provider) => ({
        name: provider.category,
        description: `${provider.category} services in Odisha.`,
        icon: 'Wrench',
      })),
    ]) await ensureCategory(category);

    const ownerUsers = await Promise.all(productOwners.map((owner) =>
      ensureSeedUser(owner, 'customer'),
    ));
    for (const product of products) {
      const location = findCity(product.city, product.district);
      if (!location) throw new Error(`Invalid Odisha location in listing seed: ${product.city}, ${product.district}`);
      await Listing.findOneAndUpdate(
        { seedKey: product.key },
        {
          $setOnInsert: {
            seedKey: product.key,
            isSeedData: true,
            ownerId: ownerUsers[product.owner]._id,
            title: product.title,
            description: product.description,
            category: product.category,
            transactionType: product.transactionType,
            price: product.price,
            condition: product.condition,
            availability: 'Unconfirmed',
            images: [`https://images.unsplash.com/${product.image}?auto=format&fit=crop&w=900&q=80`],
            location: {
              city: location.name,
              district: location.district,
              state: 'Odisha',
              locality: product.locality.trim(),
            },
          },
        },
        { upsert: true, setDefaultsOnInsert: true, runValidators: true },
      );
    }

    for (const providerDetails of serviceProviders) {
      const user = await ensureSeedUser({
        name: providerDetails.name,
        email: `${providerDetails.key}@seed.needhub.invalid`,
        phone: `91000000${String(serviceProviders.indexOf(providerDetails) + 1).padStart(2, '0')}`,
        profileImage: `https://images.unsplash.com/${providerDetails.image}?auto=format&fit=crop&w=240&h=240&q=80`,
      }, 'provider');
      const location = findCity(providerDetails.city, providerDetails.district);
      if (!location) throw new Error(`Invalid Odisha location in provider seed: ${providerDetails.city}, ${providerDetails.district}`);
      const provider = await ensureProvider(user, {
        bio: providerDetails.bio,
        experience: providerDetails.experience,
        city: location.name,
        district: location.district,
        serviceAreas: providerDetails.areas,
        categories: [providerDetails.category],
        skills: providerDetails.skills,
        portfolioImages: providerDetails.portfolio.map((image) =>
          `https://images.unsplash.com/${image}?auto=format&fit=crop&w=900&q=80`,
        ),
      });
      await Service.findOneAndUpdate(
        { seedKey: `service-${providerDetails.key}` },
        {
          $setOnInsert: {
            seedKey: `service-${providerDetails.key}`,
            isSeedData: true,
            providerId: provider._id,
            title: providerDetails.title,
            description: providerDetails.description,
            category: providerDetails.category,
            price: providerDetails.price,
            priceType: providerDetails.priceType,
            location: location.name,
            images: [`https://images.unsplash.com/${providerDetails.portfolio[0]}?auto=format&fit=crop&w=900&q=80`],
            availability: 'Unconfirmed',
          },
        },
        { upsert: true, setDefaultsOnInsert: true, runValidators: true },
      );
      await SampleReview.findOneAndUpdate(
        { seedKey: `sample-review-${providerDetails.key}` },
        {
          $setOnInsert: {
            seedKey: `sample-review-${providerDetails.key}`,
            isSeedData: true,
            providerId: provider._id,
            rating: 5,
            comment: `Illustrative example only: a customer might describe their ${providerDetails.category.toLowerCase()} service experience here.`,
          },
        },
        { upsert: true, setDefaultsOnInsert: true, runValidators: true },
      );
    }
    console.log(`Marketplace catalogue ensured: ${products.length} products and ${serviceProviders.length} provider profiles.`);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seed().catch((error) => {
    console.error('Marketplace catalogue seeding failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { seed };
