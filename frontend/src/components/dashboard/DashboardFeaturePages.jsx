import { useEffect, useState } from 'react';
import api from '../../api';
import DashboardHeader from './DashboardHeader';

export function AdminCatalogueSection({ kind }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const isProducts = kind === 'products';

  useEffect(() => {
    let active = true;
    api.get(isProducts ? '/listings' : '/services', { params: isProducts ? { limit: 50 } : {} })
      .then(({ data }) => { if (active) setItems(data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Catalogue could not be loaded'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isProducts]);

  return (
    <>
      <DashboardHeader title={isProducts ? 'Listings' : 'Services'} subtitle="Read-only view of the public NEEDHUB catalogue" />
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <div className="loading">Loading catalogue…</div> : items.length ? (
        <div className="dashboard-catalogue-grid">
          {items.map((item) => (
            <article key={item._id}>
              <span className="listing-category">{item.category}</span>
              <h2>{item.title}</h2>
              <p>{isProducts ? `${item.location.city}, ${item.location.district}` : item.location}</p>
              <strong>₹{Number(item.price).toLocaleString('en-IN')}</strong>
              <small>{!item.availability || item.availability === 'Unconfirmed' ? 'Availability not confirmed' : item.availability}</small>
            </article>
          ))}
        </div>
      ) : <div className="empty-inline">No public {isProducts ? 'listings' : 'services'} are available.</div>}
    </>
  );
}

export function AdminLocationsSection() {
  const [locations, setLocations] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/locations/odisha')
      .then(({ data }) => { if (active) setLocations(data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Locations could not be loaded'); });
    return () => { active = false; };
  }, []);

  return (
    <>
      <DashboardHeader title="Locations" subtitle="Odisha locations currently supported by the marketplace" />
      {error && <p className="form-error" role="alert">{error}</p>}
      {!locations && !error ? <div className="loading">Loading locations…</div> : locations && (
        <section className="dashboard-section">
          <div className="section-title"><h2>{locations.state}</h2><span>{locations.cities.length} cities and towns</span></div>
          <div className="location-admin-grid">{locations.cities.map((city) => <span key={city.name}>{city.name}<small>{city.district}</small></span>)}</div>
        </section>
      )}
    </>
  );
}

export function UnavailableFeatureSection({ title, message }) {
  return (
    <>
      <DashboardHeader title={title} subtitle="This workspace section is not connected to a platform feature yet" />
      <section className="dashboard-section"><p className="muted">{message}</p></section>
    </>
  );
}
