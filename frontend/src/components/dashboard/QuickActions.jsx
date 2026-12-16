import { ChevronRight } from 'lucide-react';

export default function QuickActions({ role, onNavigate }) {
  const actions = role === 'customer'
    ? [['My Bookings', 'Track requests and appointments'], ['Messages', 'Chat with a confirmed booking provider'], ['Booking Tracking', 'View provider location when shared'], ['Pending Quotations', 'Compare and respond to offers'], ['Saved Listings', 'Return to products you saved'], ['My Reviews', 'Rate completed services']]
    : role === 'provider'
      ? [['Service Requests', 'Respond to new customer needs'], ['Active Bookings', 'Start journeys and share your location'], ['Messages', 'Chat with customers on confirmed bookings'], ['My Services', 'Manage your public listings'], ['Profile Management', 'Update details and verification']]
      : [['Provider Verifications', 'Review providers waiting for approval'], ['Users', 'Manage customer and provider accounts'], ['Bookings', 'Monitor marketplace activity']];

  return (
    <section className="quick-actions">
      <div className="section-title"><div><span className="kicker">Quick actions</span><h2>What would you like to do?</h2></div></div>
      <div className="quick-action-grid">
        {actions.map(([label, hint]) => (
          <button key={label} onClick={() => onNavigate(label)}>
            <strong>{label}</strong><span>{hint}</span><ChevronRight />
          </button>
        ))}
      </div>
    </section>
  );
}
