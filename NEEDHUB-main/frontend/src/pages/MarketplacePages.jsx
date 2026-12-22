import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BadgeCheck, BriefcaseBusiness, ClipboardList, MapPin, Search, Star, X } from 'lucide-react';
import api from '../api';
import useAuth from '../context/useAuth';
import MarketplaceLayout from '../layouts/MarketplaceLayout';
import useOdishaLocations from '../hooks/useOdishaLocations';

const fetchServices = (filters) => api.get('/services', { params: filters });

export function ServicesPage() {
  const query = new URLSearchParams(window.location.search);
  const [services, setServices] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState(query.get('search') || '');
  const [category, setCategory] = useState(query.get('category') || '');
  const [location, setLocation] = useState(query.get('location') || '');
  const [minPrice, setMinPrice] = useState(query.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(query.get('maxPrice') || '');
  const { cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await fetchServices({ search, category, location, minPrice, maxPrice });
      setServices(data.data);
      setLoadError('');
    } catch (error) {
      const message = error.response?.data?.message || 'Unable to load services';
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const initialQuery = new URLSearchParams(window.location.search);
    const filters = {
      search: initialQuery.get('search') || '',
      category: initialQuery.get('category') || '',
      location: initialQuery.get('location') || '',
      minPrice: initialQuery.get('minPrice') || '',
      maxPrice: initialQuery.get('maxPrice') || '',
    };
    fetchServices(filters)
      .then(({ data }) => { if (active) setServices(data.data); })
      .catch((error) => {
        if (!active) return;
        const message = error.response?.data?.message || 'Unable to load services';
        setLoadError(message);
        toast.error(message);
      })
      .finally(() => { if (active) setLoading(false); });
    api.get('/categories')
      .then(({ data }) => { if (active) setCategoryOptions(data.data); })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Unable to load service categories');
      });
    return () => { active = false; };
  }, []);
  const submit = (event) => { event.preventDefault(); load(); };

  return (
    <MarketplaceLayout>
      <main className="page-shell">
        <div className="page-heading"><div><span className="kicker">Marketplace</span><h1>Find local services</h1></div><span>{services.length} services found</span></div>
        <form className="filter-bar" onSubmit={submit}>
          <label><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search services" /></label>
          <select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categoryOptions.map((item) => <option key={item._id} value={item.name}>{item.name}</option>)}</select>
          <label><MapPin size={18} /><select aria-label="Odisha city or town" disabled={locationsLoading || Boolean(locationsError)} value={location} onChange={(event) => setLocation(event.target.value)}><option value="">All Odisha locations</option>{cities.map((city) => <option key={city.name} value={city.name}>{city.name}, {city.district}</option>)}</select></label>
          <input aria-label="Minimum price" type="number" min="0" placeholder="Min ₹" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
          <input aria-label="Maximum price" type="number" min="0" placeholder="Max ₹" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
          <button className="btn btn-primary" type="submit">Search</button>
        </form>
        {locationsError && <p className="form-error" role="alert">{locationsError}</p>}
        {loading ? <div className="loading">Loading services...</div> : loadError ? (
          <div className="empty-state"><Search /><h2>Services are unavailable</h2><p>{loadError}</p><button className="btn btn-soft" onClick={load}>Try again</button></div>
        ) : services.length === 0 ? (
          <div className="empty-state"><Search /><h2>No services found</h2><p>Try another search or category.</p></div>
        ) : (
          <div className="service-grid">
            {services.map((service) => (
              <Link to={`/provider/${service.providerId?._id}`} className="service-card" key={service._id}>
                <div className="service-cover">{service.images?.[0] ? <img src={service.images[0]} alt="" loading="lazy" /> : <BriefcaseBusiness />}<span>{service.category}</span></div>
                <div className="service-body"><div className="provider-line"><span className="mini-avatar">{service.providerId?.userId?.name?.[0] || 'P'}</span><span>{service.providerId?.userId?.name || 'NEEDHUB Provider'}{service.providerId?.verificationStatus === 'Verified' && <BadgeCheck />}</span></div><h3>{service.title}</h3><p>{service.description}</p><div className="service-meta"><strong>₹{service.price}<small> / {service.priceType}</small></strong><span><MapPin /> {service.location || 'Local area'}</span></div><small className="listing-availability">{service.availability === 'Unconfirmed' ? 'Availability not confirmed' : service.availability}</small></div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </MarketplaceLayout>
  );
}

export function ProviderDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const { cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();
  const [data, setData] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [providerError, setProviderError] = useState('');
  const [reviewsError, setReviewsError] = useState('');
  const [booking, setBooking] = useState({ serviceId: '', description: user?.address?.city || '', location: user?.address?.city || '', preferredDate: '', preferredTime: '' });
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    let active = true;
    api.get(`/providers/${id}`)
      .then(({ data: response }) => { if (active) setData(response.data); })
      .catch((error) => { if (active) setProviderError(error.response?.data?.message || 'Provider profile could not be loaded'); });
    api.get(`/reviews/provider/${id}`, { params: { includeSamples: true } })
      .then(({ data: response }) => { if (active) setReviews(response.data); })
      .catch((error) => { if (active) setReviewsError(error.response?.data?.message || 'Provider reviews could not be loaded'); })
      .finally(() => { if (active) setReviewsLoading(false); });
    return () => { active = false; };
  }, [id]);

  const submit = async (event) => {
    event.preventDefault();
    if (!user) return window.location.assign('/login');
    try {
      await api.post('/bookings', booking);
      toast.success('Service request submitted');
      setShowForm(false);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to submit request');
    }
  };

  if (!data && providerError) return <MarketplaceLayout><main className="page-shell"><div className="empty-state" role="alert"><h1>Provider unavailable</h1><p>{providerError}</p><Link className="btn btn-soft" to="/services">Browse services</Link></div></main></MarketplaceLayout>;
  if (!data) return <MarketplaceLayout><div className="loading page-shell">Loading provider...</div></MarketplaceLayout>;
  const { provider, services } = data;
  return (
    <MarketplaceLayout>
      <main className="page-shell provider-page">
        <div className="provider-header"><div className="provider-avatar-large">{provider.userId?.profileImage ? <img src={provider.userId.profileImage} alt="" /> : provider.userId?.name?.[0] || 'P'}</div><div><span className="kicker">{provider.city || 'Local services'}</span><h1>{provider.userId?.name || 'NEEDHUB Provider'} {provider.verificationStatus === 'Verified' && <BadgeCheck />}</h1><p>{provider.bio || 'Professional local service provider.'}</p><small>{provider.experience} years of experience · {provider.availability === 'Unconfirmed' ? 'Availability not confirmed' : provider.availability}</small></div><div className="provider-rating"><Star /><strong>{provider.rating?.toFixed(1) || '0.0'}</strong><small>{provider.totalReviews || 0} reviews</small></div></div>
        {provider.verificationStatus !== 'Verified' && <p className="provider-notice" role="status">This profile is not verified. Service requests are not available.</p>}
        {provider.verificationStatus === 'Verified' && provider.availability !== 'Available' && <p className="provider-notice" role="status">This provider is not accepting service requests right now.</p>}
        <div className="provider-layout">
          <section><h2>Services</h2>{provider.skills?.length > 0 && <div className="provider-skills">{provider.skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}{provider.serviceAreas?.length > 0 && <p className="provider-service-areas">Service areas: {provider.serviceAreas.join(', ')}</p>}{services.length ? services.map((service) => <article className="provider-service" key={service._id}><div><h3>{service.title}</h3><p>{service.description}</p><small className="listing-availability">{service.availability === 'Unconfirmed' ? 'Availability not confirmed' : service.availability}</small></div><div><strong>₹{service.price}</strong><small>{service.priceType}</small>{provider.verificationStatus === 'Verified' && provider.availability === 'Available' && ['Available', 'Schedule on request'].includes(service.availability) && <button className="btn btn-primary" onClick={() => { setBooking({ ...booking, serviceId: service._id }); setShowForm(true); }}>Request service</button>}</div></article>) : <div className="empty-state"><ClipboardList /><p>No active services yet.</p></div>}{provider.portfolioImages?.length > 0 && <div className="provider-portfolio"><h3>Portfolio</h3><div>{provider.portfolioImages.map((image) => <img src={image} alt="" key={image} loading="lazy" />)}</div></div>}</section>
          <aside className="review-panel"><h2>Reviews</h2>{reviewsError ? <p className="form-error" role="alert">{reviewsError}</p> : reviewsLoading ? <p className="muted">Loading reviews…</p> : reviews.length ? reviews.map((review) => <article className={review.isSample ? 'sample-review' : ''} key={review._id}><div><strong>{review.isSample ? 'Illustrative sample' : review.customerId?.name || 'Customer'}</strong><span aria-label={`${review.isSample ? 'Sample' : 'Customer'} rating: ${review.rating} out of 5`}>{'★'.repeat(review.rating)}</span></div>{review.isSample && <small className="sample-review-notice">Sample only — not submitted by a customer or linked to a completed booking.</small>}<p>{review.comment}</p></article>) : <p className="muted">No reviews yet.</p>}</aside>
        </div>
        {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={submit}><div className="modal-title"><h2>Request a service</h2><button type="button" onClick={() => setShowForm(false)} aria-label="Close request form"><X /></button></div><label>Describe the work<textarea required minLength={10} value={booking.description} onChange={(event) => setBooking({ ...booking, description: event.target.value })} /></label><label>Service location in Odisha<select required disabled={locationsLoading || Boolean(locationsError)} value={booking.location} onChange={(event) => setBooking({ ...booking, location: event.target.value })}><option value="">Select city or town</option>{cities.map((city) => <option key={city.name} value={city.name}>{city.name}, {city.district}</option>)}</select></label>{locationsError && <p className="form-error" role="alert">{locationsError}</p>}<div className="form-row"><label>Preferred date<input type="date" required value={booking.preferredDate} onChange={(event) => setBooking({ ...booking, preferredDate: event.target.value })} /></label><label>Preferred time<input type="time" required value={booking.preferredTime} onChange={(event) => setBooking({ ...booking, preferredTime: event.target.value })} /></label></div><button className="btn btn-primary" type="submit" disabled={locationsLoading || Boolean(locationsError)}>Submit request</button></form></div>}
      </main>
    </MarketplaceLayout>
  );
}
