import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AirVent, ArrowRight, BookOpen, BriefcaseBusiness, Brush, CheckCircle2,
  ChevronRight, Drill, Droplets, HeartHandshake, House, MapPin, Plug,
  Refrigerator, Search, Sparkles, UserRound, Wrench,
} from 'lucide-react';
import api from '../api';
import { categoryIcons, listingCategoryIcons } from '../data/categories';
import ProductCard from '../components/common/ProductCard';
import ContactForm from '../components/common/ContactForm';
import MarketplaceLayout from '../layouts/MarketplaceLayout';
import useAuth from '../context/useAuth';
import useOdishaLocations from '../hooks/useOdishaLocations';
import { saveRecentSearch } from '../utils/recentSearches';

const serviceCategoryOptions = [
  ['Electrician', Plug],
  ['Plumber', Wrench],
  ['AC Repair', AirVent],
  ['Home Cleaning', Sparkles],
  ['Carpenter', Drill],
  ['Painter', Brush],
  ['Appliance Repair', Refrigerator],
  ['RO Repair', Droplets],
  ['Pest Control', Sparkles],
  ['Computer Repair', BookOpen],
];

const reasons = [
  [MapPin, 'Odisha-focused', 'Discover listings and services that belong to Odisha communities.'],
  [HeartHandshake, 'Local connections', 'Connect directly with people and service professionals nearby.'],
  [Search, 'Easy discovery', 'Find products and useful services with simple filters.'],
  [CheckCircle2, 'Clear details', 'Compare real listing descriptions, prices, categories, and locations.'],
];

function SearchFields({ search, setSearch, city, setCity, cities, disabled = false, onSubmit }) {
  return (
    <form className="odisha-search-form" onSubmit={onSubmit}>
      <label className="search-keyword"><Search aria-hidden="true" /><span className="sr-only">Product or service</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Product, category, or service" />
      </label>
      <label className="search-location"><MapPin aria-hidden="true" /><span className="sr-only">Odisha location</span>
        <select required disabled={disabled || !cities.length} value={city} onChange={(event) => setCity(event.target.value)}>
          <option value="">Select Odisha location</option>
          {cities.map((item) => <option key={`${item.name}-${item.district}`} value={item.name}>{item.name}, {item.district}</option>)}
        </select>
      </label>
      <button className="btn btn-primary" type="submit"><Search size={17} /> Search</button>
    </form>
  );
}

function ServiceCard({ service }) {
  const provider = service.providerId;
  const providerName = provider?.userId?.name || 'Service provider';
  const Icon = categoryIcons[service.category] || Wrench;
  const image = service.images?.[0] || provider?.userId?.profileImage;
  return (
    <Link to={`/provider/${service.providerId?._id}`} className="home-service-card">
      <div className="home-service-image">
        {image ? <img src={image} alt="" loading="lazy" /> : <Icon aria-hidden="true" />}
      </div>
      <div className="home-service-provider">
        <span>{provider?.userId?.profileImage ? <img src={provider.userId.profileImage} alt="" loading="lazy" /> : <UserRound aria-hidden="true" />}</span>
        <strong>{providerName}</strong>
        {provider?.verificationStatus === 'Verified' && <small>Verified provider</small>}
      </div>
      <span className="listing-category">{service.category}</span>
      <h3>{service.title}</h3>
      <p>{service.description}</p>
      <div className="service-card-bottom"><span><MapPin size={14} /> {service.location}, Odisha</span><strong>₹{Number(service.price).toLocaleString('en-IN')} <small>{service.priceType}</small></strong></div>
      <small className="listing-availability">{service.availability === 'Unconfirmed' ? 'Availability not confirmed' : service.availability}</small>
    </Link>
  );
}

export default function Home() {
  const { cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('Bhubaneswar');
  const [categories, setCategories] = useState([]);
  const [listingCategories, setListingCategories] = useState([]);
  const [featuredListings, setFeaturedListings] = useState([]);
  const [homeServices, setHomeServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exploreKind, setExploreKind] = useState('service');
  const [exploreCategory, setExploreCategory] = useState('');
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/categories'),
      api.get('/listings/categories'),
      api.get('/listings', { params: { limit: 4 } }),
      api.get('/services', { params: { location: 'Bhubaneswar' } }),
    ]).then((responses) => {
      if (!active) return;
      const failures = [];
      const [serviceCategoriesResponse, itemCategoriesResponse, listingResponse, serviceResponse] = responses;
      if (serviceCategoriesResponse.status === 'fulfilled') setCategories(serviceCategoriesResponse.value.data.data);
      else failures.push({ section: 'service categories', error: serviceCategoriesResponse.reason });
      if (itemCategoriesResponse.status === 'fulfilled') setListingCategories(itemCategoriesResponse.value.data.data);
      else failures.push({ section: 'item categories', error: itemCategoriesResponse.reason });
      if (listingResponse.status === 'fulfilled') setFeaturedListings(listingResponse.value.data.data);
      else failures.push({ section: 'featured products', error: listingResponse.reason });
      if (serviceResponse.status === 'fulfilled') setHomeServices(serviceResponse.value.data.data);
      else failures.push({ section: 'Bhubaneswar services', error: serviceResponse.reason });
      if (failures.length) console.error('Homepage data could not be loaded:', failures);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const submitSearch = (event) => {
    event.preventDefault();
    if (!city) return toast.error('Please select a city or town in Odisha');
    const url = `/browse?search=${encodeURIComponent(search)}&city=${encodeURIComponent(city)}`;
    if (user?.role === 'customer') {
      try {
        saveRecentSearch(user.id, { label: search.trim() || 'All listings', url });
      } catch {
        toast.error('Search will continue, but could not be saved to recent searches');
      }
    }
    navigate(url);
  };
  const submitExplore = (event) => {
    event.preventDefault();
    if (!city) return toast.error('Please select a city or town in Odisha');
    const params = new URLSearchParams({ kind: exploreKind, city });
    if (search.trim()) params.set('search', search.trim());
    if (exploreCategory) params.set('category', exploreCategory);
    navigate(`/browse?${params.toString()}`);
  };
  const allCategories = [
    ...listingCategories.map((name) => ({ name, Icon: listingCategoryIcons[name] || Wrench, kind: 'product' })),
    ...categories.map(({ name }) => ({ name, Icon: categoryIcons[name] || BriefcaseBusiness, kind: 'service' })),
    ...serviceCategoryOptions
      .filter(([name]) => !categories.some((category) => category.name === name))
      .map(([name, Icon]) => ({ name, Icon, kind: 'service' })),
  ];
  const homeServiceCategories = [
    ...new Set([
      ...serviceCategoryOptions.map(([name]) => name),
      ...categories.filter(({ name }) => name === 'Home Services').map(({ name }) => name),
    ]),
  ];

  return (
    <MarketplaceLayout>
      <main className="odisha-home">
        <section className="odisha-hero">
          <div className="odisha-hero-inner">
            <div className="odisha-hero-copy">
              <span className="eyebrow"><MapPin size={16} /> Made for Odisha communities</span>
              <h1>Everything You Need,<br /><span>Right Here in Odisha.</span></h1>
              <p>Discover, rent, buy and access useful local products and services with NEEDHUB.</p>
              <div className="bhubaneswar-tagline"><House size={18} /><strong>Explore local services in Bhubaneswar.</strong></div>
              <SearchFields search={search} setSearch={setSearch} city={city} setCity={setCity} cities={cities} disabled={locationsLoading || Boolean(locationsError)} onSubmit={submitSearch} />
              {locationsError && <p className="form-error" role="alert">{locationsError}. Please try again later to choose an Odisha location.</p>}
              <div className="odisha-hero-actions">
                <Link className="btn btn-dark" to={`/browse?city=${encodeURIComponent(city || 'Bhubaneswar')}`}>Browse now <ArrowRight size={17} /></Link>
                <Link className="btn btn-outline-light" to="/listings/new">List your item <BriefcaseBusiness size={17} /></Link>
              </div>
            </div>
            <div className="odisha-hero-art" aria-hidden="true">
              <div className="hero-art-orbit orbit-one" /><div className="hero-art-orbit orbit-two" />
              <div className="hero-art-card"><span><House /></span><div><strong>Local, useful, nearby</strong><small>Explore Odisha listings</small></div><MapPin /></div>
              <div className="hero-art-pin"><MapPin /><span>Odisha</span></div>
              <div className="hero-art-spark spark-one">✦</div><div className="hero-art-spark spark-two">✦</div>
            </div>
          </div>
          <div className="hero-place-label"><span /> Starting in Bhubaneswar · Odisha</div>
        </section>
        <section className="home-search-section" aria-labelledby="market-search-title">
          <div className="home-search-heading"><span className="kicker">Search NEEDHUB</span><h2 id="market-search-title">What are you looking for?</h2><p>Search local products or services and choose a location in Odisha.</p></div>
          <SearchFields search={search} setSearch={setSearch} city={city} setCity={setCity} cities={cities} disabled={locationsLoading || Boolean(locationsError)} onSubmit={submitSearch} />
          <div className="search-suggestions"><span>Popular:</span>{['Home Services', 'Electronics', 'Furniture'].map((term) => <button key={term} type="button" onClick={() => { setSearch(term); navigate(`/browse?search=${encodeURIComponent(term)}&city=${encodeURIComponent(city || 'Bhubaneswar')}`); }}>{term}</button>)}</div>
        </section>

        <section className="home-section categories-section" id="categories">
          <div className="home-section-heading"><div><span className="kicker">Find your category</span><h2>Explore what’s available</h2><p>Choose a category to see currently published products and services. A category does not guarantee a current listing.</p></div><Link to="/browse">Browse all <ArrowRight size={16} /></Link></div>
          {allCategories.length ? <div className="odisha-category-grid">{allCategories.map(({ name, Icon, kind }) => (
            <Link className="odisha-category-card" key={`${kind}-${name}`} to={`/browse?category=${encodeURIComponent(name)}&kind=${kind}`}>
              <span className="odisha-category-icon"><Icon aria-hidden="true" /></span><span className="category-kind">{kind === 'product' ? 'Products' : 'Services'}</span><strong>{name}</strong><ChevronRight aria-hidden="true" />
            </Link>
          ))}</div> : <div className="market-empty">{loading ? 'Loading categories…' : 'No categories are available right now.'}</div>}
        </section>

        <section className="home-section featured-products-section" aria-labelledby="featured-products-title">
          <div className="home-section-heading">
            <div><span className="kicker">From Odisha communities</span><h2 id="featured-products-title">Products to explore</h2><p>Browse current products for sale or rent. Confirm availability directly with the owner.</p></div>
            <Link to="/browse?kind=product">Browse products <ArrowRight size={16} /></Link>
          </div>
          {featuredListings.length
            ? <div className="market-listing-grid">{featuredListings.slice(0, 4).map((listing) => <ProductCard key={listing._id} listing={listing} />)}</div>
            : <div className="market-empty">{loading ? 'Loading products…' : 'No product listings are available right now.'}</div>}
        </section>

        <section className="home-section discovery-explore-section" aria-labelledby="discovery-explore-title">
          <div className="home-section-heading">
            <div><span className="kicker">Explore NEEDHUB</span><h2 id="discovery-explore-title">Explore what’s near you</h2><p>Search published listings by product or service and Odisha location.</p></div>
          </div>
          <form className="discovery-explore-form" onSubmit={submitExplore}>
            <label>What would you like to explore?
              <select value={exploreKind} onChange={(event) => { setExploreKind(event.target.value); setExploreCategory(''); }}>
                <option value="service">Local services</option><option value="product">Local products</option>
              </select>
            </label>
            <label>Search
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search a product or service" />
            </label>
            <label>Category
              <select value={exploreCategory} onChange={(event) => setExploreCategory(event.target.value)}>
                <option value="">All categories</option>
                {(exploreKind === 'service'
                  ? [...new Set([...serviceCategoryOptions.map(([name]) => name), ...categories.map(({ name }) => name)])]
                  : listingCategories).map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label>Odisha city or town
              <select required disabled={locationsLoading || Boolean(locationsError) || !cities.length} value={city} onChange={(event) => setCity(event.target.value)}>
                <option value="">Select Odisha location</option>{cities.map((item) => <option key={`${item.name}-${item.district}`} value={item.name}>{item.name}, {item.district}</option>)}
              </select>
            </label>
            <button className="btn btn-primary" type="submit"><Search size={16} /> Explore listings</button>
            <Link className="btn btn-soft" to="/browse?kind=product">Browse local products</Link>
          </form>
          {locationsError && <p className="form-error" role="alert">{locationsError}</p>}
        </section>

        <section className="home-services-section" id="home-services">
          <div className="home-section-heading"><div><span className="kicker">Local help, nearby</span><h2>Home Services at Your Doorstep in Bhubaneswar</h2><p>Explore service categories and current provider listings. Requests can be sent through a provider’s published service profile.</p></div></div>
          {homeServices.length > 0 && <div className="home-service-grid">{homeServices.slice(0, 4).map((service) => <ServiceCard key={service._id} service={service} />)}</div>}
          <div className="home-service-category-section">
            <h3>Explore service categories</h3>
            <div className="home-service-category-grid">
              {homeServiceCategories.map((name) => {
                const Icon = serviceCategoryOptions.find(([categoryName]) => categoryName === name)?.[1] || categoryIcons[name] || Wrench;
                return <Link key={name} to={`/services?category=${encodeURIComponent(name)}&location=Bhubaneswar`}><span><Icon aria-hidden="true" /></span>{name}<ArrowRight size={15} /></Link>;
              })}
            </div>
          </div>
          <div className="home-service-actions">
            <Link className="btn btn-primary" to="/services?location=Bhubaneswar">Explore Services <ArrowRight size={16} /></Link>
            <Link className="btn btn-soft" to="/services?location=Bhubaneswar">Request a Service <ArrowRight size={16} /></Link>
          </div>
        </section>

        <section className="home-section how-section" id="about">
          <div className="home-section-heading centered"><div><span className="kicker">Simple and local</span><h2>How NEEDHUB works</h2><p>Go from a local search to your next useful find in a few steps.</p></div></div>
          <div className="how-grid">
            {[['01', Search, 'Search', 'Find the product or service you need in Odisha.'], ['02', HeartHandshake, 'Connect', 'Connect with local providers or item owners.'], ['03', CheckCircle2, 'Get started', 'Agree on the details and get started directly.']].map(([number, Icon, title, description]) => (
              <article className="how-card" key={number}><span className="how-number">{number}</span><Icon /><h3>{title}</h3><p>{description}</p></article>
            ))}
          </div>
        </section>

        <section className="home-section why-section">
          <div className="home-section-heading"><div><span className="kicker">Built around here</span><h2>Why choose NEEDHUB?</h2><p>A practical local marketplace for Odisha.</p></div></div>
          <div className="why-grid">{reasons.map(([Icon, title, description]) => <article key={title}><span><Icon /></span><div><h3>{title}</h3><p>{description}</p></div></article>)}</div>
        </section>

        <section className="home-quick-links" aria-labelledby="quick-links-heading">
          <div><span className="kicker">Keep exploring</span><h2 id="quick-links-heading">Quick links</h2></div>
          <div className="quick-links-grid">
            <Link to="/"><House /> Home</Link><Link to="/browse">Browse items and services</Link><Link to="/categories">Categories</Link><Link to="/about">About NEEDHUB</Link><Link to="/my-listings">My listings</Link><Link to="/feedback">Feedback & reviews</Link>
          </div>
        </section>

        <section className="contact-section" id="contact">
          <div className="contact-copy"><span className="kicker">We’re listening</span><h2>Contact NEEDHUB</h2><p>Send a message to the NEEDHUB team. We’ll review your enquiry.</p><div className="contact-location"><MapPin /><span>Serving Odisha<br /><strong>Bhubaneswar is our starting location</strong></span></div></div>
          <ContactForm />
        </section>
      </main>
    </MarketplaceLayout>
  );
}
