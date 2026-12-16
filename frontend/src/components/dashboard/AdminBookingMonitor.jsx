import { useEffect, useState } from 'react';
import api from '../../api';

const bookingStatuses = [
  'Requested', 'Accepted', 'Provider On The Way', 'Arrived', 'Service Started', 'Completed', 'Cancelled',
  'Quoted', 'Pending', 'Confirmed', 'In Progress', 'Rejected',
];

const emptyFilters = { status: '', from: '', to: '', category: '', customer: '', provider: '' };

export default function AdminBookingMonitor({ categories = [] }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(emptyFilters);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const params = Object.fromEntries(Object.entries(appliedFilters).filter(([, value]) => value));
    api.get('/admin/bookings', { params })
      .then(({ data }) => {
        if (active) {
          setBookings(data.data);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) {
          setBookings([]);
          setError(requestError.response?.data?.message || 'Bookings could not be loaded.');
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [appliedFilters]);

  const changeFilter = (event) => {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  };
  const resetFilters = () => {
    setLoading(true);
    setFilters({ ...emptyFilters });
    setAppliedFilters({ ...emptyFilters });
  };

  return (
    <section className="dashboard-section admin-booking-monitor">
      <div className="section-title"><h2>Booking overview</h2><span>{bookings.length} matching bookings</span></div>
      <form className="admin-booking-filters" onSubmit={(event) => { event.preventDefault(); setLoading(true); setAppliedFilters({ ...filters }); }}>
        <label>Status<select name="status" value={filters.status} onChange={changeFilter}><option value="">All statuses</option>{bookingStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label>From<input type="date" name="from" value={filters.from} onChange={changeFilter} /></label>
        <label>To<input type="date" name="to" value={filters.to} onChange={changeFilter} /></label>
        <label>Service category<select name="category" value={filters.category} onChange={changeFilter}><option value="">All categories</option>{categories.map((category) => <option key={category._id} value={category.name}>{category.name}</option>)}</select></label>
        <label>Customer<input name="customer" value={filters.customer} onChange={changeFilter} maxLength={100} placeholder="Name or email" /></label>
        <label>Provider<input name="provider" value={filters.provider} onChange={changeFilter} maxLength={100} placeholder="Name or email" /></label>
        <div className="admin-booking-filter-actions"><button className="btn btn-primary" type="submit">Apply filters</button><button className="btn btn-soft" type="button" onClick={resetFilters}>Reset</button></div>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <div className="loading">Loading bookings…</div>
        : bookings.length ? (
          <div className="booking-list admin-booking-list">
            {bookings.map((booking) => {
              const amount = booking.quotationId?.amount ?? booking.serviceId?.price;
              return (
                <article key={booking._id}>
                  <div>
                    <span className={`status ${booking.status.toLowerCase().replaceAll(' ', '-')}`}>{booking.status}</span>
                    <h3>{booking.serviceId?.title || 'Service booking'}</h3>
                    <p>{booking.customerId?.name || 'Customer'} · {booking.description}</p>
                    <small>{booking.providerId?.userId?.name || 'Provider'} · {booking.serviceId?.category || 'Uncategorized'} · {booking.location} · {new Date(booking.preferredDate).toLocaleDateString()}</small>
                  </div>
                  <strong>{amount !== undefined ? `₹${Number(amount).toLocaleString('en-IN')}` : 'Price on request'}</strong>
                </article>
              );
            })}
          </div>
        ) : <div className="empty-inline">{error ? 'Try adjusting the filters and search again.' : 'No bookings match these filters.'}</div>}
    </section>
  );
}
