import { useState } from 'react';
import { CalendarDays, CheckCircle2, MapPin, UserRound } from 'lucide-react';
import { ProviderBookingActions } from './ChatTrackingSection';

const customerGroups = [
  { title: 'Upcoming Bookings', statuses: ['Requested', 'Pending', 'Quoted', 'Accepted', 'Confirmed'] },
  { title: 'Active Bookings', statuses: ['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'] },
  { title: 'Completed Bookings', statuses: ['Completed'] },
  { title: 'Cancelled Bookings', statuses: ['Cancelled', 'Rejected'] },
];

const providerGroups = [
  { title: 'New Requests', statuses: ['Requested', 'Pending', 'Quoted'] },
  { title: 'Accepted Jobs', statuses: ['Accepted', 'Confirmed'] },
  { title: 'Active Jobs', statuses: ['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'] },
  { title: 'Completed Jobs', statuses: ['Completed'] },
  { title: 'Cancelled Jobs', statuses: ['Cancelled', 'Rejected'] },
];

const stageNames = ['Requested', 'Accepted', 'Provider On The Way', 'Arrived', 'Service Started', 'Completed'];
const stageIndexes = {
  Requested: 0,
  Pending: 0,
  Quoted: 0,
  Accepted: 1,
  Confirmed: 1,
  'Provider On The Way': 2,
  Arrived: 3,
  'Service Started': 4,
  'In Progress': 4,
  Completed: 5,
};

function sameId(left, right) {
  return String(left?._id || left || '') === String(right?._id || right || '');
}

function BookingTimeline({ booking }) {
  const currentIndex = stageIndexes[booking.status] ?? -1;
  const history = booking.statusHistory || [];
  const eventForStage = (stage) => history.find((item) => (
    item.status === stage
    || (stage === 'Requested' && ['Pending', 'Quoted'].includes(item.status))
    || (stage === 'Accepted' && item.status === 'Confirmed')
    || (stage === 'Service Started' && item.status === 'In Progress')
  ));
  const recordedStages = new Set(history.map((item) => item.status));
  const isCancelled = ['Cancelled', 'Rejected'].includes(booking.status);
  return (
    <ol className="booking-timeline" aria-label="Booking status timeline">
      {stageNames.map((stage, index) => {
        const complete = recordedStages.has(stage) || (!isCancelled && index < currentIndex);
        const current = !isCancelled && index === currentIndex;
        const event = eventForStage(stage);
        const timestamp = event?.changedAt ? new Date(event.changedAt) : null;
        return (
          <li className={`${complete ? 'is-complete' : ''}${current ? ' is-current' : ''}`} key={stage}>
            <span>{complete ? <CheckCircle2 size={15} /> : index + 1}</span>
            <small>{stage}</small>
            {timestamp && !Number.isNaN(timestamp.getTime()) && <time dateTime={timestamp.toISOString()}>{timestamp.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>}
          </li>
        );
      })}
      {isCancelled && (
        <li className="is-current is-cancelled">
          <span>×</span><small>Cancelled</small>
          {eventForStage('Cancelled')?.changedAt && <time>{new Date(eventForStage('Cancelled').changedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>}
        </li>
      )}
    </ol>
  );
}

function BookingCard({
  role, booking, quotation, onUpdateStatus, onCancel, onTrack, onRespond, onStatusChange,
}) {
  const [busy, setBusy] = useState(false);
  const service = booking.serviceId || {};
  const providerName = booking.providerId?.userId?.name || 'Service provider';
  const customerName = booking.customerId?.name || 'Customer';
  const amount = quotation?.amount ?? service.price;
  const date = booking.preferredDate ? new Date(booking.preferredDate) : null;
  const request = ['Requested', 'Pending'].includes(booking.status);
  const cancelable = ['Requested', 'Pending', 'Quoted', 'Accepted', 'Confirmed', 'Provider On The Way', 'Arrived'].includes(booking.status);
  const trackable = ['Accepted', 'Confirmed', 'Provider On The Way', 'Arrived', 'Service Started', 'In Progress'].includes(booking.status);
  const runAction = async (action, ...args) => {
    setBusy(true);
    try {
      await action(...args);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="managed-booking-card">
      <div className="managed-booking-heading">
        <div>
          <span className={`status ${booking.status.toLowerCase().replaceAll(' ', '-')}`}>{booking.status}</span>
          <h3>{service.title || 'Service booking'}</h3>
          <p>{booking.description}</p>
        </div>
        <strong className="managed-booking-price">
          {amount !== undefined ? `₹${Number(amount).toLocaleString('en-IN')}` : 'Price on request'}
          <small>{quotation ? 'Quoted price' : service.priceType ? `${service.priceType} price` : 'Service price'}</small>
        </strong>
      </div>
      <div className="managed-booking-meta">
        <span><UserRound size={15} />{role === 'customer' ? providerName : customerName}</span>
        <span><CalendarDays size={15} />{date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Date not set'}{booking.preferredTime ? ` · ${booking.preferredTime}` : ''}</span>
        <span><MapPin size={15} />{booking.location}</span>
        {service.category && <span>{service.category}</span>}
      </div>
      <BookingTimeline booking={booking} />
      <div className="managed-booking-actions">
        {role === 'provider' && request && (
          <>
            <button type="button" className="btn btn-soft" disabled={busy} onClick={() => runAction(onUpdateStatus, booking._id, 'Cancelled')}>Reject request</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => runAction(onUpdateStatus, booking._id, 'Accepted')}>{busy ? 'Updating…' : 'Accept request'}</button>
          </>
        )}
        {role === 'provider' && ['Accepted', 'Confirmed'].includes(booking.status) && (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => runAction(onUpdateStatus, booking._id, 'Provider On The Way')}>{busy ? 'Updating…' : 'Start journey'}</button>
        )}
        {role === 'provider' && ['Provider On The Way', 'Arrived', 'Service Started', 'In Progress'].includes(booking.status) && (
          <ProviderBookingActions booking={booking} onStatusChange={onStatusChange} />
        )}
        {role === 'provider' && booking.status === 'Arrived' && (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => runAction(onUpdateStatus, booking._id, 'Service Started')}>{busy ? 'Updating…' : 'Start service'}</button>
        )}
        {role === 'provider' && ['Service Started', 'In Progress'].includes(booking.status) && (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => runAction(onUpdateStatus, booking._id, 'Completed')}>{busy ? 'Updating…' : 'Complete service'}</button>
        )}
        {role === 'customer' && trackable && (
          <button type="button" className="btn btn-soft" onClick={() => onTrack(booking._id)}>Track booking</button>
        )}
        {role === 'customer' && cancelable && (
          <button type="button" className="btn btn-soft" disabled={busy} onClick={() => runAction(onCancel, booking._id)}>{busy ? 'Updating…' : 'Cancel booking'}</button>
        )}
        {role === 'customer' && quotation?.status === 'Pending' && (
          <div className="quote-actions">
            <button type="button" className="btn btn-soft" disabled={busy} onClick={() => runAction(onRespond, quotation._id, 'Rejected')}>Decline quote</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => runAction(onRespond, quotation._id, 'Accepted')}>{busy ? 'Updating…' : 'Accept quote'}</button>
          </div>
        )}
      </div>
    </article>
  );
}

export default function BookingManagement({
  role, selectedPage, bookings, quotations, onUpdateStatus, onCancel, onTrack, onRespond, onStatusChange,
}) {
  const groups = role === 'customer' ? customerGroups : providerGroups;
  let visibleGroups = groups;
  if (role === 'provider' && selectedPage === 'Active Bookings') {
    visibleGroups = groups.filter((group) => ['Accepted Jobs', 'Active Jobs'].includes(group.title));
  }
  if (role === 'provider' && selectedPage === 'Completed Jobs') {
    visibleGroups = groups.filter((group) => ['Completed Jobs', 'Cancelled Jobs'].includes(group.title));
  }
  return (
    <div className="booking-management">
      {visibleGroups.map((group) => {
        const items = bookings.filter((booking) => group.statuses.includes(booking.status));
        return (
          <section className="dashboard-section booking-group" key={group.title}>
            <div className="section-title"><h2>{group.title}</h2><span>{items.length} {items.length === 1 ? 'booking' : 'bookings'}</span></div>
            {items.length ? (
              <div className="managed-booking-list">
                {items.map((booking) => {
                  const quotation = quotations.find((item) => sameId(item.bookingId, booking._id));
                  return (
                    <BookingCard
                      key={booking._id}
                      role={role}
                      booking={booking}
                      quotation={quotation}
                      onUpdateStatus={onUpdateStatus}
                      onCancel={onCancel}
                      onTrack={onTrack}
                      onRespond={onRespond}
                      onStatusChange={onStatusChange}
                    />
                  );
                })}
              </div>
            ) : <div className="empty-inline">No {group.title.toLowerCase()} right now.</div>}
          </section>
        );
      })}
    </div>
  );
}
