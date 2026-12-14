import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, Banknote, CheckCircle2, ChevronDown, CreditCard,
  Landmark, Loader2, RefreshCw, Smartphone,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';

// ── Razorpay script loader ────────────────────────────────────────────────────
function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const METHOD_ICONS = {
  upi:        <Smartphone size={18} />,
  card:       <CreditCard size={18} />,
  netbanking: <Landmark size={18} />,
  cash:       <Banknote size={18} />,
};

const PAYMENT_METHODS = [
  { key: 'razorpay', label: 'Pay Online', sub: 'UPI · Google Pay · PhonePe · Paytm · Card · Net Banking', icon: <CreditCard size={18} /> },
  { key: 'cash',     label: 'Cash on Service', sub: 'Pay directly to the professional at your doorstep',   icon: <Banknote size={18} /> },
];

// ── Single booking payment card ───────────────────────────────────────────────
function BookingPayCard({ booking, onPaid }) {
  const [expanded, setExpanded]   = useState(false);
  const [method,   setMethod]     = useState('razorpay');
  const [paying,   setPaying]     = useState(false);
  const [paid,     setPaid]       = useState(false);
  const [txn,      setTxn]        = useState(null);
  const [existing, setExisting]   = useState(null);
  const [checkDone,setCheckDone]  = useState(false);

  // Check if already paid
  useEffect(() => {
    api.get(`/payments/booking/${booking._id}`)
      .then(({ data }) => {
        if (data.data?.status === 'paid') {
          setPaid(true);
          setTxn(data.data);
        }
      })
      .catch(() => {})
      .finally(() => setCheckDone(true));
  }, [booking._id]);

  const service   = booking.serviceId;
  const quotation = booking.quotationId;
  const baseAmount = quotation?.amount ?? service?.price ?? 0;
  const platformFee = Math.round(baseAmount * 2 / 100);
  const total = baseAmount + platformFee;

  const handlePay = async () => {
    setPaying(true);
    try {
      if (method === 'cash') {
        const { data } = await api.post('/payments/cash', { bookingId: booking._id });
        setPaid(true);
        setTxn(data.data);
        toast.success('Cash payment recorded!');
        onPaid?.();
        return;
      }

      // Razorpay online
      const loaded = await loadRazorpay();
      if (!loaded) { toast.error('Payment gateway could not be loaded. Check your internet connection.'); return; }

      const { data: orderData } = await api.post('/payments/create-order', { bookingId: booking._id });
      const order = orderData.data;

      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key:         order.razorpayKeyId,
          amount:      order.amount,
          currency:    order.currency,
          name:        'NEEDHUB',
          description: `Payment for ${order.serviceName}`,
          order_id:    order.razorpayOrderId,
          prefill: {
            name:    order.customerName,
            email:   order.customerEmail,
            contact: order.customerPhone,
          },
          theme: { color: '#246bfd' },
          handler: async (response) => {
            try {
              const { data: vData } = await api.post('/payments/verify', {
                razorpayOrderId:  response.razorpay_order_id,
                razorpayPaymentId:response.razorpay_payment_id,
                razorpaySignature:response.razorpay_signature,
                paymentId:        order.paymentId,
                method:           'razorpay',
              });
              setPaid(true);
              setTxn(vData.data);
              toast.success('Payment successful!');
              onPaid?.();
              resolve();
            } catch (err) {
              toast.error(err.response?.data?.message || 'Payment verification failed');
              reject(err);
            }
          },
          modal: {
            ondismiss: async () => {
              await api.post('/payments/fail', { paymentId: order.paymentId, reason: 'Dismissed by user' }).catch(() => {});
              toast.error('Payment was not completed');
              reject(new Error('dismissed'));
            },
          },
        });
        rzp.open();
      });
    } catch (err) {
      if (err?.message !== 'dismissed') {
        toast.error(err.response?.data?.message || 'Payment failed. Please try again.');
      }
    } finally {
      setPaying(false);
    }
  };

  if (!checkDone) return null;

  if (paid) {
    return (
      <div className="pay-card pay-card--paid">
        <div className="pay-card-header">
          <CheckCircle2 size={18} className="pay-paid-icon" />
          <div>
            <strong className="pay-card-title">{service?.title || 'Service'}</strong>
            <small className="pay-card-sub">Booking #{String(booking._id).slice(-8).toUpperCase()}</small>
          </div>
          <span className="status confirmed pay-status-badge">Paid</span>
        </div>
        {txn && (
          <div className="pay-txn-row">
            <span>Transaction ID: <strong>{txn.transactionId}</strong></span>
            <span>₹{txn.totalAmount?.toLocaleString('en-IN')}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pay-card">
      <button
        className="pay-card-header pay-card-toggle"
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <CreditCard size={18} className="pay-card-icon" />
        <div className="pay-card-info">
          <strong className="pay-card-title">{service?.title || 'Service'}</strong>
          <small className="pay-card-sub">
            Booking #{String(booking._id).slice(-8).toUpperCase()} · {booking.status}
          </small>
        </div>
        <span className="pay-card-amount">₹{total.toLocaleString('en-IN')}</span>
        <ChevronDown size={16} className={`pay-chevron${expanded ? ' open' : ''}`} />
      </button>

      {expanded && (
        <div className="pay-card-body">
          {/* Breakdown */}
          <div className="pay-breakdown">
            <div className="pay-row"><span>Service charge</span><span>₹{baseAmount.toLocaleString('en-IN')}</span></div>
            <div className="pay-row"><span>Platform fee (2%)</span><span>₹{platformFee.toLocaleString('en-IN')}</span></div>
            <div className="pay-row pay-row--total"><span>Total payable</span><strong>₹{total.toLocaleString('en-IN')}</strong></div>
          </div>

          {/* Method selector */}
          <p className="pay-label">Choose payment method</p>
          <div className="pay-methods">
            {PAYMENT_METHODS.map((m) => (
              <label key={m.key} className={`pay-method${method === m.key ? ' selected' : ''}`}>
                <input type="radio" name={`pm-${booking._id}`} value={m.key} checked={method === m.key} onChange={() => setMethod(m.key)} />
                <span className="pay-method-icon">{m.icon}</span>
                <span className="pay-method-info">
                  <strong>{m.label}</strong>
                  <small>{m.sub}</small>
                </span>
              </label>
            ))}
          </div>

          <button
            className="btn btn-primary pay-cta"
            type="button"
            onClick={handlePay}
            disabled={paying}
          >
            {paying ? <><Loader2 size={15} className="spin-icon" /> Processing…</> : `Pay ₹${total.toLocaleString('en-IN')}`}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main Payments Section ─────────────────────────────────────────────────────
export default function PaymentsSection({ bookings }) {
  // Show only bookings that need payment (Completed or any active booking with a quotation amount)
  const payable = bookings.filter((b) => {
    const hasAmount = b.quotationId?.amount > 0 || b.serviceId?.price > 0;
    const notCancelled = !['Cancelled', 'Rejected'].includes(b.status);
    return hasAmount && notCancelled;
  });

  const [refresh, setRefresh] = useState(0);

  if (!payable.length) {
    return (
      <section className="dashboard-section">
        <div className="empty-inline">
          No bookings with payment due. Once a provider quotes your booking and you accept, the payment option will appear here.
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="dashboard-section pay-section">
        <div className="section-title">
          <h2>Pending Payments</h2>
          <span>{payable.length} booking{payable.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="pay-list">
          {payable.map((b) => (
            <BookingPayCard key={b._id} booking={b} onPaid={() => setRefresh((r) => r + 1)} />
          ))}
        </div>
      </section>

      <section className="dashboard-section">
        <div className="pay-info-grid">
          <div className="pay-info-card">
            <CheckCircle2 size={20} style={{ color: '#20a66a' }} />
            <div>
              <strong>Secure payments</strong>
              <p>All online transactions are processed by Razorpay using 256-bit SSL encryption.</p>
            </div>
          </div>
          <div className="pay-info-card">
            <AlertTriangle size={20} style={{ color: '#f59e0b' }} />
            <div>
              <strong>Refund policy</strong>
              <p>Refunds for cancelled bookings are processed within 5–7 business days.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
