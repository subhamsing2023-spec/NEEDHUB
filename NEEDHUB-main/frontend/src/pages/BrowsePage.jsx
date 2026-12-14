import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { MapPin, Search, Wrench } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api';
import ProductCard from '../components/common/ProductCard';
import MarketplaceLayout from '../layouts/MarketplaceLayout';
import useOdishaLocations from '../hooks/useOdishaLocations';
import useAuth from '../context/useAuth';
import { saveRecentSearch } from '../utils/recentSearches';

const itemCategories = ['Electronics', 'Furniture', 'Home Appliances', 'Vehicles', 'Books', 'Fashion', 'Sports Equipment', 'Tools & Equipment', 'Other Items'];

export default function BrowseRoute() {
  const { search: locationSearch } = useLocation();
  return <BrowsePage key={locationSearch} />;
}

function ServiceResult({ service }) {
  return (
    <Link to={`/provider/${service.providerId?._id}`} className="service-card">
      <div className="service-cover">{service.images?.[0] ? <img src={service.images[0]} alt="" loading="lazy" /> : <Wrench />}<span>{service.category}</span></div>
      <div className="service-body"><h2>{service.title}</h2><p>{service.description}</p>
        <div className="service-meta"><strong>₹{Number(service.price).toLocaleString('en-IN')}<small> / {service.priceType}</small></strong><span><MapPin /> {service.location || 'Odisha'}</span></div>
        <small className="listing-availability">{service.availability === 'Unconfirmed' ? 'Availability not confirmed' : service.availability}</small>
      </div>
    </Link>
  );
}

function BrowsePage() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { cities, districts, loading: locationsLoading, error: locationsError } = useOdishaLocations();
  const [kind, setKind] = useState(params.get('kind') || 'all');
  const [search, setSearch] = useState(params.get('search') || '');
  const [category, setCategory] = useState(params.get('category') || '');
  const [city, setCity] = useState(params.get('city') || '');
  const [district, setDistrict] = useState(params.get('district') || '');
  const [transactionType, setTransactionType] = useState(params.get('transactionType') || '');
  const [minPrice, setMinPrice] = useState(params.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(params.get('maxPrice') || '');
  const [products, setProducts] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [serviceCategories, setServiceCategories] = useState([]);

  useEffect(() => {
    let active = true;
    api.get('/categories')
      .then(({ data }) => { if (active) setServiceCategories(data.data); })
      .catch((error) => { if (active) console.error('Browse service categories could not be loaded:', error); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const initial = {
      kind: params.get('kind') || 'all',
      search: params.get('search') || '',
      category: params.get('category') || '',
      city: params.get('city') || '',
      district: params.get('district') || '',
      transactionType: params.get('transactionType') || '',
      minPrice: params.get('minPrice') || '',
      maxPrice: params.get('maxPrice') || '',
    };
    const listingParams = { search: initial.search, category: initial.kind === 'service' ? '' : initial.category, city: initial.city, district: initial.district, transactionType: initial.transactionType, minPrice: initial.minPrice, maxPrice: initial.maxPrice, limit: 50 };
    const serviceParams = { search: initial.search, category: initial.kind === 'product' ? '' : initial.category, minPrice: initial.minPrice, maxPrice: initial.maxPrice };
    const serviceRequest = () => {
      if (initial.city) return api.get('/services', { params: { ...serviceParams, location: initial.city } });
      if (!initial.district) return api.get('/services', { params: serviceParams });
      const districtCities = cities.filter((item) => item.district === initial.district);
      return Promise.allSettled(districtCities.map((item) => api.get('/services', { params: { ...serviceParams, location: item.name } })))
        .then((responses) => {
          const successful = responses.filter((response) => response.status === 'fulfilled');
          if (!successful.length && responses.length) throw responses[0].reason;
          return { data: { data: successful.flatMap((response) => response.value.data.data) } };
        });
    };
    Promise.allSettled([
      initial.kind === 'service' ? Promise.resolve(null) : api.get('/listings', { params: listingParams }),
      initial.kind === 'product' ? Promise.resolve(null) : serviceRequest(),
    ]).then((settled) => {
      if (!active) return;
      const failures = [];
      if (settled[0].status === 'fulfilled') setProducts(settled[0].value?.data.data || []);
      else { setProducts([]); failures.push({ section: 'product listings', error: settled[0].reason }); }
      if (settled[1].status === 'fulfilled') setServices(settled[1].value?.data.data || []);
      else { setServices([]); failures.push({ section: 'services', error: settled[1].reason }); }
      if (failures.length) console.error('Browse results could not be loaded:', failures);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params, cities]);

  const submit = (event) => {
    event.preventDefault();
    const next = {};
    for (const [key, value] of Object.entries({ kind, search, category, city, district, transactionType, minPrice, maxPrice })) {
      if (value) next[key] = value;
    }
    if (user?.role === 'customer') {
      try {
        const query = new URLSearchParams(next);
        saveRecentSearch(user.id, { label: search.trim() || category || (kind === 'all' ? 'All listings' : `${kind} listings`), url: `/browse?${query.toString()}` });
      } catch {
        toast.error('Search will continue, but could not be saved to recent searches');
      }
    }
    setParams(next);
  };
  const clearFilters = () => {
    setSearch(''); setCategory(''); setCity(''); setDistrict(''); setTransactionType(''); setMinPrice(''); setMaxPrice('');
    setParams(kind === 'all' ? {} : { kind });
  };
  const categories = [...new Set(kind === 'product' ? itemCategories : kind === 'service' ? serviceCategories.map((item) => item.name) : [...itemCategories, ...serviceCategories.map((item) => item.name)])];
  const allResults = [...products.map((item) => ({ type: 'product', item })), ...services.map((item) => ({ type: 'service', item }))];

  return (
    <MarketplaceLayout>
      <main className="page-shell browse-page">
        <div className="page-heading"><div><span className="kicker">Local marketplace</span><h1>Browse products and services</h1><p>Discover current listings across available locations.</p></div><span>{loading ? 'Searching…' : `${allResults.length} results`}</span></div>
        <form className="browse-filter-form" onSubmit={submit}>
          <div className="browse-type-tabs" role="group" aria-label="Result type">{[['all', 'All'], ['product', 'Products'], ['service', 'Services']].map(([value, label]) => <button key={value} type="button" className={kind === value ? 'selected' : ''} onClick={() => { setKind(value); setCategory(''); }}>{label}</button>)}</div>
          <div className="browse-filter-grid">
            <label className="browse-search"><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products, categories, or services" /></label>
            <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
            <label>City / town<select disabled={locationsLoading || Boolean(locationsError)} value={city} onChange={(event) => { setCity(event.target.value); setDistrict(''); }}><option value="">All locations</option>{cities.map((item) => <option key={item.name} value={item.name}>{item.name}, {item.district}</option>)}</select></label>
            <label>District<select disabled={locationsLoading || Boolean(locationsError)} value={district} onChange={(event) => { setDistrict(event.target.value); setCity(''); }}><option value="">All districts</option>{districts.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
            {kind !== 'service' && <label>Listing type<select value={transactionType} onChange={(event) => setTransactionType(event.target.value)}><option value="">Sale or rent</option><option value="Sell">For sale</option><option value="Rent">For rent</option></select></label>}
            <label>Minimum price<input type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} placeholder="₹ min" /></label>
            <label>Maximum price<input type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="₹ max" /></label>
          </div>
          <div className="browse-filter-actions"><button className="btn btn-primary"><Search size={16} /> Search</button><button type="button" className="btn btn-soft" onClick={clearFilters}>Clear filters</button></div>
        </form>
        {loading ? <div className="loading">Loading Odisha listings…</div> : !allResults.length ? (
          <div className="empty-state"><Search /><h2>No results found</h2><p>Try clearing a filter or searching another available location. Only published listings are shown.</p><button className="btn btn-soft" onClick={clearFilters}>Clear filters</button></div>
        ) : <div className="browse-results-grid">{allResults.map(({ type, item }) => type === 'product' ? <ProductCard key={`product-${item._id}`} listing={item} /> : <ServiceResult key={`service-${item._id}`} service={item} />)}</div>}
      </main>
    </MarketplaceLayout>
  );
}
