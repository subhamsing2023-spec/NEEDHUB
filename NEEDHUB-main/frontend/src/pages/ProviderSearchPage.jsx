import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, BriefcaseBusiness, MapPin, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api';
import MarketplaceLayout from '../layouts/MarketplaceLayout';
import useOdishaLocations from '../hooks/useOdishaLocations';

export default function ProviderSearchPage() {
  const query = new URLSearchParams(window.location.search);
  const [providers, setProviders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState(query.get('search') || '');
  const [category, setCategory] = useState(query.get('category') || '');
  const [city, setCity] = useState(query.get('city') || '');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const { cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();

  const loadProviders = async (filters) => {
    setLoading(true);
    setLoadError('');
    try {
      const { data } = await api.get('/providers', { params: filters });
      setProviders(data.data);
    } catch (error) {
      setLoadError(error.response?.data?.message || 'Provider search is unavailable');
      toast.error(error.response?.data?.message || 'Provider search is unavailable');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const initialQuery = new URLSearchParams(window.location.search);
    api.get('/providers', {
      params: {
        search: initialQuery.get('search') || '',
        category: initialQuery.get('category') || '',
        city: initialQuery.get('city') || '',
      },
    })
      .then(({ data }) => { if (active) setProviders(data.data); })
      .catch((error) => {
        if (!active) return;
        const message = error.response?.data?.message || 'Provider search is unavailable';
        setLoadError(message);
        toast.error(message);
      })
      .finally(() => { if (active) setLoading(false); });
    api.get('/categories')
      .then(({ data }) => { if (active) setCategories(data.data); })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Categories could not be loaded');
      });
    return () => { active = false; };
  }, []);

  const submit = (event) => {
    event.preventDefault();
    loadProviders({ search, category, city });
  };

  return (
    <MarketplaceLayout>
      <main className="page-shell">
        <div className="page-heading"><div><span className="kicker">NEEDHUB professionals</span><h1>Search providers</h1></div><span>{providers.length} providers</span></div>
        <form className="filter-bar provider-search-bar" onSubmit={submit}>
          <label><Search size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, skill, or service" /></label>
          <select aria-label="Service category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item._id} value={item.name}>{item.name}</option>)}</select>
          <label><MapPin size={18} /><select aria-label="Odisha city" disabled={locationsLoading || Boolean(locationsError)} value={city} onChange={(event) => setCity(event.target.value)}><option value="">All Odisha locations</option>{cities.map((item) => <option key={item.name} value={item.name}>{item.name}, {item.district}</option>)}</select></label>
          <button className="btn btn-primary" type="submit">Search</button>
        </form>
        {locationsError && <p className="form-error" role="alert">{locationsError}</p>}
        {loading ? <div className="loading">Searching providers…</div> : loadError ? (
          <div className="empty-state" role="alert"><h2>Search unavailable</h2><p>{loadError}</p><button className="btn btn-soft" onClick={submit}>Try again</button></div>
        ) : providers.length ? (
          <div className="provider-search-grid">
            {providers.map((provider) => (
              <Link className="provider-search-card" to={`/provider/${provider._id}`} key={provider._id}>
                <span className="provider-search-avatar">{provider.userId?.profileImage ? <img src={provider.userId.profileImage} alt="" /> : <BriefcaseBusiness />}</span>
                <span className="provider-search-info">
                  <strong>{provider.userId?.name || 'NEEDHUB professional'}{provider.verificationStatus === 'Verified' && <BadgeCheck aria-label="Verified" />}</strong>
                  <span>{provider.categories?.join(', ')}{provider.subcategory ? ` · ${provider.subcategory}` : ''}</span>
                  <small><MapPin /> {provider.city}, {provider.district} · {provider.experience} years' experience</small>
                  <small>{provider.skills?.slice(0, 4).join(' · ')}</small>
                </span>
              </Link>
            ))}
          </div>
        ) : <div className="empty-state"><BriefcaseBusiness /><h2>No providers found</h2><p>Try a different city, category, or search term.</p></div>}
      </main>
    </MarketplaceLayout>
  );
}
