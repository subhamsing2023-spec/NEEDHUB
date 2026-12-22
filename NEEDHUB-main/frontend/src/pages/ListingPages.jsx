import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Pencil, PlusCircle, Trash2, Wrench } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api';
import MarketplaceLayout from '../layouts/MarketplaceLayout';
import useAuth from '../context/useAuth';
import useOdishaLocations from '../hooks/useOdishaLocations';
import SaveListingButton from '../components/common/SaveListingButton';

const initialForm = {
  title: '', description: '', category: '', transactionType: 'Sell',
  price: '', condition: 'Good', availability: 'Available', district: '', city: '', locality: '', imagesText: '',
};
const fetchMyListings = () => api.get('/listings/mine').then(({ data }) => data.data);

function ListingForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { districts, cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();
  const [form, setForm] = useState(initialForm);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isEditing = Boolean(id);

  useEffect(() => {
    let active = true;
    api.get('/listings/categories').then(({ data }) => { if (active) setCategories(data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Listing categories could not be loaded'); });
    if (id) {
      api.get('/listings/mine').then(({ data }) => {
        if (!active) return;
        const listing = data.data.find((item) => item._id === id);
        if (!listing) {
          setError('This listing could not be found in your account.');
          return;
        }
        setForm({
          title: listing.title, description: listing.description, category: listing.category,
          transactionType: listing.transactionType, price: String(listing.price), condition: listing.condition,
          availability: listing.availability || 'Available',
          district: listing.location.district, city: listing.location.city,
          locality: listing.location.locality || '', imagesText: (listing.images || []).join('\n'),
        });
      }).catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Your listing could not be loaded');
      }).finally(() => { if (active) setLoading(false); });
    }
    return () => { active = false; };
  }, [id]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value, ...(key === 'district' ? { city: '' } : {}) }));
  const submit = async (event) => {
    event.preventDefault();
    if (!user) return navigate('/login');
    setSaving(true);
    setError('');
    const images = form.imagesText.split(/\n|,/).map((value) => value.trim()).filter(Boolean);
    if (images.some((url) => !/^https?:\/\/\S+$/i.test(url))) {
      setSaving(false);
      return toast.error('Enter valid public image URLs, one per line');
    }
    const payload = {
      title: form.title, description: form.description, category: form.category,
      transactionType: form.transactionType, price: Number(form.price), condition: form.condition,
      availability: form.availability,
      images, location: { city: form.city, district: form.district, state: 'Odisha', locality: form.locality },
    };
    try {
      const { data } = isEditing ? await api.put(`/listings/${id}`, payload) : await api.post('/listings', payload);
      toast.success(isEditing ? 'Listing updated' : 'Listing created');
      navigate(`/listings/${data.data._id}`);
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Unable to save listing';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || loading) return <MarketplaceLayout><div className="loading page-shell">Loading listing form…</div></MarketplaceLayout>;
  if (!user) return <MarketplaceLayout><main className="page-shell"><div className="empty-state"><h1>Sign in to list an item</h1><p>Your listing will be connected to your account.</p><Link className="btn btn-primary" to="/login">Sign in</Link></div></main></MarketplaceLayout>;

  return (
    <MarketplaceLayout>
      <main className="page-shell listing-form-page">
        <Link className="back-link" to="/my-listings"><ArrowLeft size={16} /> My listings</Link>
        <header className="page-heading"><div><span className="kicker">Odisha marketplace</span><h1>{isEditing ? 'Edit your listing' : 'List an item'}</h1><p>Share a product for sale or rent with people in Odisha.</p></div></header>
        <form className="listing-edit-form" onSubmit={submit}>
          {error && <p className="form-error" role="alert">{error}</p>}
          {locationsError && <p className="form-error" role="alert">{locationsError}</p>}
          <label>Listing title<input required maxLength={120} value={form.title} onChange={(event) => update('title', event.target.value)} placeholder="What are you listing?" /></label>
          <div className="form-row">
            <label>Category<select required value={form.category} onChange={(event) => update('category', event.target.value)}><option value="">Select category</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
            <label>Listing type<select value={form.transactionType} onChange={(event) => update('transactionType', event.target.value)}><option value="Sell">For sale</option><option value="Rent">For rent</option></select></label>
          </div>
          <div className="form-row">
            <label>Price (₹)<input type="number" min="0" step="0.01" required value={form.price} onChange={(event) => update('price', event.target.value)} /></label>
            <label>Condition<select value={form.condition} onChange={(event) => update('condition', event.target.value)}><option>New</option><option>Like new</option><option>Good</option><option>Fair</option></select></label>
          </div>
          <label>Availability<select value={form.availability} onChange={(event) => update('availability', event.target.value)}><option value="Available">Available</option><option value="Unavailable">Unavailable</option><option value="Unconfirmed">Availability not confirmed</option></select></label>
          <label>Description<textarea required minLength={10} maxLength={3000} rows={6} value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="Describe the item and its condition." /></label>
          <div className="listing-location-fieldset"><h2><MapPin size={18} /> Odisha location</h2><div className="form-row">
            <label>District<select required disabled={locationsLoading || Boolean(locationsError)} value={form.district} onChange={(event) => update('district', event.target.value)}><option value="">Select district</option>{districts.map((district) => <option key={district.name} value={district.name}>{district.name}</option>)}</select></label>
            <label>City / town<select required disabled={locationsLoading || !form.district || Boolean(locationsError)} value={form.city} onChange={(event) => update('city', event.target.value)}><option value="">Select city or town</option>{cities.filter((item) => item.district === form.district).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
          </div><label>Locality (optional)<input maxLength={120} value={form.locality} onChange={(event) => update('locality', event.target.value)} /></label></div>
          <label>Image URLs (optional)<textarea rows={3} value={form.imagesText} onChange={(event) => update('imagesText', event.target.value)} placeholder="Add public image URLs, one per line" /><small>Image uploads are not currently supported. Use public image links or leave this blank.</small></label>
          <div className="listing-form-actions"><button type="button" className="btn btn-soft" onClick={() => navigate('/my-listings')}>Cancel</button><button className="btn btn-primary" disabled={saving || locationsLoading || Boolean(locationsError) || !categories.length}><PlusCircle size={16} /> {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Publish listing'}</button></div>
        </form>
      </main>
    </MarketplaceLayout>
  );
}

export function CreateListingPage() {
  return <ListingForm />;
}

export function EditListingPage() {
  return <ListingForm />;
}

export function MyListingsPage() {
  const { user, loading: authLoading } = useAuth();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removingId, setRemovingId] = useState('');

  const retry = () => {
    setLoading(true);
    setError('');
    fetchMyListings().then(setListings)
      .catch((requestError) => setError(requestError.response?.data?.message || 'Your listings could not be loaded'))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    fetchMyListings()
      .then((items) => { if (active) setListings(items); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Your listings could not be loaded'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user]);
  const remove = async (id) => {
    if (!window.confirm('Remove this listing from the marketplace?')) return;
    setRemovingId(id);
    try {
      await api.delete(`/listings/${id}`);
      setListings((current) => current.map((item) => item._id === id ? { ...item, isActive: false } : item));
      toast.success('Listing removed');
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Unable to remove listing');
    } finally {
      setRemovingId('');
    }
  };

  return (
    <MarketplaceLayout>
      <main className="page-shell my-listings-page">
        <div className="page-heading"><div><span className="kicker">Your marketplace activity</span><h1>My listings</h1><p>Manage the products you have shared with Odisha.</p></div><Link className="btn btn-primary" to="/listings/new"><PlusCircle size={17} /> List an item</Link></div>
        {authLoading || loading ? <div className="loading">Loading your listings…</div> : !user ? <div className="empty-state"><h2>Sign in to view your listings</h2><Link className="btn btn-primary" to="/login">Sign in</Link></div> : error ? <div className="empty-state" role="alert"><h2>Your listings are unavailable</h2><p>{error}</p><button className="btn btn-soft" onClick={retry}>Try again</button></div> : listings.length ? <div className="my-listings-grid">{listings.map((item) => (
          <article className={`my-listing-card ${item.isActive ? '' : 'inactive'}`} key={item._id}>
            <div className="my-listing-info"><span className={`status ${item.isActive ? 'confirmed' : ''}`}>{item.isActive ? 'Active' : 'Removed'}</span><span className="listing-category">{item.category} · {item.transactionType}</span><h2>{item.isActive ? <Link to={`/listings/${item._id}`}>{item.title}</Link> : item.title}</h2><p><MapPin size={15} /> {item.location.city}, {item.location.district}, Odisha</p><strong>₹{Number(item.price).toLocaleString('en-IN')}</strong></div>
            <div className="my-listing-actions"><Link className="btn btn-soft" to={`/listings/${item._id}/edit`}><Pencil size={15} /> Edit</Link>{item.isActive && <button className="btn btn-danger-soft" disabled={removingId === item._id} onClick={() => remove(item._id)}><Trash2 size={15} /> Remove</button>}</div>
          </article>
        ))}</div> : <div className="empty-state"><Wrench /><h2>No listings yet</h2><p>Create a listing to share a product for sale or rent in Odisha.</p><Link className="btn btn-primary" to="/listings/new">Create your first listing</Link></div>}
      </main>
    </MarketplaceLayout>
  );
}

export function ListingDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.get(`/listings/${id}`).then(({ data }) => { if (active) setListing(data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Listing could not be loaded'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  if (loading) return <MarketplaceLayout><div className="loading page-shell">Loading listing…</div></MarketplaceLayout>;
  if (error || !listing) return <MarketplaceLayout><main className="page-shell"><div className="empty-state" role="alert"><h1>Listing unavailable</h1><p>{error || 'This listing is no longer available.'}</p><Link className="btn btn-soft" to="/browse">Browse listings</Link></div></main></MarketplaceLayout>;
  return (
    <MarketplaceLayout>
      <main className="page-shell listing-detail-page">
        <Link className="back-link" to="/browse"><ArrowLeft size={16} /> Back to browse</Link>
        <div className="listing-detail-layout">
          <section className="listing-detail-main">
            <div className="listing-detail-image">{listing.images?.[0] ? <img src={listing.images[0]} alt={listing.title} /> : <Wrench aria-hidden="true" />}</div>
            {listing.images?.length > 1 && <div className="listing-detail-thumbnails">{listing.images.slice(1).map((image) => <img key={image} src={image} alt="" loading="lazy" />)}</div>}
            <div className="listing-description"><span className="kicker">About this item</span><h2>Description</h2><p>{listing.description}</p></div>
          </section>
          <aside className="listing-detail-aside">
            <span className="listing-category">{listing.category} · {listing.transactionType}</span><h1>{listing.title}</h1>
            <strong className="listing-detail-price">₹{Number(listing.price).toLocaleString('en-IN')}</strong>
            <span className="listing-condition">Condition: {listing.condition}</span>
            <span className="listing-availability">{listing.availability === 'Unconfirmed' ? 'Availability not confirmed' : listing.availability || 'Confirm availability with the owner'}</span>
            <div className="listing-detail-location"><MapPin /><div><strong>{listing.location.city}, {listing.location.district}</strong><span>Odisha{listing.location.locality ? ` · ${listing.location.locality}` : ''}</span></div></div>
            <div className="listing-owner"><span className="mini-avatar">{listing.ownerId?.name?.[0] || 'N'}</span><div><small>Listed by</small><strong>{listing.ownerId?.name || 'NEEDHUB member'}</strong></div></div>
            <SaveListingButton listingId={listing._id} />
            {user?.id === listing.ownerId?._id ? <Link className="btn btn-primary" to={`/listings/${listing._id}/edit`}><Pencil size={16} /> Edit your listing</Link> : <div className="owner-contact-note"><p>Contact details are not shared by the marketplace. For help with this listing, reach out to NEEDHUB support.</p><Link className="btn btn-soft" to="/contact">Contact NEEDHUB</Link></div>}
          </aside>
        </div>
      </main>
    </MarketplaceLayout>
  );
}
