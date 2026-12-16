import { useEffect, useState } from 'react';
import {
  ChevronDown, ChevronUp, Download, Eye,
  Loader2, Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import useAuth from '../../context/useAuth';

// ── Status badge helper ───────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const map = {
    paid:     { cls: 'confirmed', label: 'Paid' },
    pending:  { cls: 'pending',   label: 'Pending' },
    failed:   { cls: 'cancelled', label: 'Failed' },
    refunded: { cls: 'accepted',  label: 'Refunded' },
  };
  const { cls, label } = map[status] || { cls: '', label: status };
  return <span className={`status ${cls}`}>{label}</span>;
}

// ── Invoice generator (pure-browser, no external PDF lib) ────────────────────
// Builds an HTML string and prints it to a new window, letting the browser
// save-as-PDF via the print dialog. This avoids any extra npm dependency.
function buildInvoiceHTML(payment, user) {
  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

  const statusColor = { paid: '#20a66a', pending: '#f59e0b', failed: '#c83d43', refunded: '#246bfd' };
  const sColor = statusColor[payment.status] || '#667085';

  const customerName  = payment.customer?.name  || user?.name  || '—';
  const customerEmail = payment.customer?.email || user?.email || '—';
  const customerPhone = payment.customer?.phone || user?.phone || '—';
  const addr = payment.customer?.address;
  const customerAddr = addr
    ? [addr.street, addr.locality, addr.city, addr.district, addr.state, addr.pinCode].filter(Boolean).join(', ')
    : '—';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Invoice ${payment.invoiceNumber}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Segoe UI',sans-serif;font-size:13px;color:#172033;background:#fff;padding:40px}
  .header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:32px;padding-bottom:20px;border-bottom:2px solid #246bfd}
  .brand{font-size:26px;font-weight:900;color:#172033}.brand span{color:#246bfd}
  .brand-sub{font-size:11px;color:#667085;margin-top:3px}
  .inv-meta{text-align:right}.inv-meta h2{font-size:22px;font-weight:800;color:#246bfd}
  .inv-meta small{color:#667085;font-size:12px}
  .status-pill{display:inline-block;padding:4px 14px;border-radius:999px;font-weight:700;font-size:12px;background:${sColor}22;color:${sColor};margin-top:6px;text-transform:uppercase;letter-spacing:.5px}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:28px}
  .box{padding:16px 18px;border:1px solid #edf0f5;border-radius:10px}
  .box h3{font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:#98a2b3;margin-bottom:10px}
  .box p{margin:3px 0;font-size:13px;color:#344054}
  table{width:100%;border-collapse:collapse;margin-bottom:24px}
  th{background:#f7f9fc;padding:10px 14px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#98a2b3;border-bottom:1px solid #edf0f5}
  td{padding:10px 14px;border-bottom:1px solid #f3f4f8;font-size:13px;color:#344054}
  .total-section{display:flex;justify-content:flex-end}
  .total-box{width:280px}
  .total-row{display:flex;justify-content:space-between;padding:6px 0;font-size:13px;color:#667085}
  .total-row.final{font-size:15px;font-weight:800;color:#172033;border-top:2px solid #edf0f5;margin-top:6px;padding-top:10px}
  .footer{margin-top:32px;padding-top:16px;border-top:1px solid #edf0f5;text-align:center;font-size:11px;color:#98a2b3}
  @media print{body{padding:20px}@page{margin:10mm}}
</style>
</head>
<body>
<div class="header">
  <div>
    <div class="brand"><span>NEED</span>HUB</div>
    <div class="brand-sub">Odisha's Trusted Home Services Platform</div>
  </div>
  <div class="inv-meta">
    <h2>INVOICE</h2>
    <small>${payment.invoiceNumber}</small><br/>
    <div class="status-pill">${(payment.status || '').toUpperCase()}</div>
  </div>
</div>

<div class="grid2">
  <div class="box">
    <h3>Bill To</h3>
    <p><strong>${customerName}</strong></p>
    <p>${customerEmail}</p>
    <p>${customerPhone}</p>
    <p>${customerAddr}</p>
  </div>
  <div class="box">
    <h3>Transaction Details</h3>
    <p><strong>Transaction ID:</strong> ${payment.transactionId || '—'}</p>
    <p><strong>Booking ID:</strong> ${String(payment.bookingId?._id || payment.bookingId || '').slice(-10).toUpperCase()}</p>
    <p><strong>Invoice Date:</strong> ${fmtDate(payment.paidAt || payment.createdAt)}</p>
    <p><strong>Payment Method:</strong> ${payment.methodDetail || payment.method || '—'}</p>
  </div>
</div>

<table>
  <thead>
    <tr><th>Description</th><th>Service Category</th><th>Amount</th></tr>
  </thead>
  <tbody>
    <tr>
      <td>${payment.serviceId?.title || 'Service'}</td>
      <td>${payment.serviceId?.category || '—'}</td>
      <td>${fmt(payment.serviceCharge)}</td>
    </tr>
    <tr>
      <td>Platform fee (2%)</td>
      <td>—</td>
      <td>${fmt(payment.platformFee)}</td>
    </tr>
  </tbody>
</table>

<div class="total-section">
  <div class="total-box">
    <div class="total-row"><span>Service charge</span><span>${fmt(payment.serviceCharge)}</span></div>
    <div class="total-row"><span>Platform fee</span><span>${fmt(payment.platformFee)}</span></div>
    <div class="total-row final"><span>Total Paid</span><span>${fmt(payment.totalAmount)}</span></div>
  </div>
</div>

<div class="footer">
  NEEDHUB · Bhubaneswar, Odisha, India · needhub@example.com<br/>
  This is a computer-generated invoice. No signature required.
</div>
</body>
</html>`;
}

function openInvoice(payment, user) {
  const html = buildInvoiceHTML(payment, user);
  const w = window.open('', '_blank', 'width=800,height=900');
  if (!w) { toast.error('Allow pop-ups to view the invoice'); return; }
  w.document.write(html);
  w.document.close();
}

function downloadInvoice(payment, user) {
  const html = buildInvoiceHTML(payment, user);
  const blob = new Blob([html], { type: 'text/html' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `${payment.invoiceNumber}.html`;
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Invoice downloaded — open in browser and use Print → Save as PDF');
}

// ── Payment row ───────────────────────────────────────────────────────────────
function PaymentRow({ payment, user }) {
  const [detail,  setDetail]  = useState(null);
  const [loading, setLoading] = useState(false);
  const [open,    setOpen]    = useState(false);

  const toggleDetail = async () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (detail) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/payments/${payment._id}`);
      setDetail(data.data);
    } catch {
      toast.error('Could not load payment details');
    } finally {
      setLoading(false);
    }
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const displayPayment = detail || payment;

  return (
    <div className="ph-row">
      <div className="ph-row-main" onClick={toggleDetail} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && toggleDetail()}>
        <div className="ph-row-info">
          <strong className="ph-service">{payment.serviceId?.title || 'Service'}</strong>
          <small className="ph-meta">
            {payment.transactionId} · {fmtDate(payment.paidAt || payment.createdAt)}
          </small>
        </div>
        <div className="ph-row-right">
          <span className="ph-amount">₹{Number(payment.totalAmount).toLocaleString('en-IN')}</span>
          <StatusBadge status={payment.status} />
          {open ? <ChevronUp size={16} className="ph-chevron" /> : <ChevronDown size={16} className="ph-chevron" />}
        </div>
      </div>

      {open && (
        <div className="ph-detail">
          {loading && <div className="ph-loading"><Loader2 size={18} className="spin-icon" /> Loading…</div>}
          {!loading && displayPayment && (
            <>
              <div className="ph-detail-grid">
                <div><small>Booking ID</small><span>#{String(displayPayment.bookingId?._id || displayPayment.bookingId || '').slice(-10).toUpperCase()}</span></div>
                <div><small>Invoice No.</small><span>{displayPayment.invoiceNumber}</span></div>
                <div><small>Payment Method</small><span>{displayPayment.methodDetail || displayPayment.method || '—'}</span></div>
                <div><small>Service Charge</small><span>₹{Number(displayPayment.serviceCharge).toLocaleString('en-IN')}</span></div>
                <div><small>Platform Fee</small><span>₹{Number(displayPayment.platformFee).toLocaleString('en-IN')}</span></div>
                <div><small>Total Amount</small><span>₹{Number(displayPayment.totalAmount).toLocaleString('en-IN')}</span></div>
                <div><small>Payment Date</small><span>{fmtDate(displayPayment.paidAt)}</span></div>
                <div><small>Status</small><StatusBadge status={displayPayment.status} /></div>
              </div>
              {displayPayment.status === 'paid' && (
                <div className="ph-invoice-actions">
                  <button
                    className="btn btn-soft ph-inv-btn"
                    type="button"
                    onClick={() => openInvoice(displayPayment, user)}
                  >
                    <Eye size={14} /> View Invoice
                  </button>
                  <button
                    className="btn btn-soft ph-inv-btn"
                    type="button"
                    onClick={() => downloadInvoice(displayPayment, user)}
                  >
                    <Download size={14} /> Download Invoice
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Payment History section ──────────────────────────────────────────────
export default function PaymentHistory() {
  const { user } = useAuth();
  const [payments, setPayments] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [total,    setTotal]    = useState(0);
  const [page,     setPage]     = useState(1);

  // Filters
  const [search,    setSearch]    = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom,  setDateFrom]  = useState('');
  const [dateTo,    setDateTo]    = useState('');

  const load = async (pg = 1) => {
    setLoading(true);
    try {
      const params = { page: pg, limit: 20 };
      if (statusFilter) params.status = statusFilter;
      if (dateFrom)     params.from   = dateFrom;
      if (dateTo)       params.to     = dateTo;
      const { data } = await api.get('/payments/my', { params });
      setPayments(data.data.payments);
      setTotal(data.data.total);
      setPage(pg);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load payment history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    const params = { page: 1, limit: 20 };
    if (statusFilter) params.status = statusFilter;
    if (dateFrom)     params.from   = dateFrom;
    if (dateTo)       params.to     = dateTo;

    api.get('/payments/my', { params })
      .then(({ data }) => {
        if (!active) return;
        setPayments(data.data.payments);
        setTotal(data.data.total);
        setPage(1);
      })
      .catch((err) => {
        if (active) toast.error(err.response?.data?.message || 'Could not load payment history');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [statusFilter, dateFrom, dateTo]);

  // Client-side search filter
  const filtered = payments.filter((p) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      p.transactionId?.toLowerCase().includes(q) ||
      String(p.bookingId?._id || p.bookingId || '').toLowerCase().includes(q) ||
      p.serviceId?.title?.toLowerCase().includes(q) ||
      p.invoiceNumber?.toLowerCase().includes(q)
    );
  });

  return (
    <>
      {/* Filters */}
      <section className="dashboard-section ph-filters-section">
        <div className="ph-filters">
          <div className="ph-search-wrap">
            <Search size={15} className="ph-search-icon" />
            <input
              className="ph-search-input"
              placeholder="Search by Transaction ID, Booking ID or service name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="ph-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
          </select>
          <input type="date" className="ph-date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} title="From date" />
          <input type="date" className="ph-date" value={dateTo}   onChange={(e) => setDateTo(e.target.value)}   title="To date" />
          <button className="btn btn-soft ph-reset-btn" type="button" onClick={() => { setSearch(''); setStatusFilter(''); setDateFrom(''); setDateTo(''); }}>Reset</button>
        </div>
      </section>

      {/* Results */}
      <section className="dashboard-section">
        <div className="section-title">
          <h2>Transaction History</h2>
          <span>{total} record{total !== 1 ? 's' : ''}</span>
        </div>

        {loading && (
          <div className="ph-loading"><Loader2 size={18} className="spin-icon" /> Loading transactions…</div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="empty-inline">
            {payments.length === 0 ? 'No payment transactions yet.' : 'No transactions match your search.'}
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <div className="ph-list">
            {filtered.map((p) => (
              <PaymentRow key={p._id} payment={p} user={user} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {total > 20 && (
          <div className="ph-pagination">
            <button className="btn btn-soft" type="button" disabled={page <= 1} onClick={() => load(page - 1)}>Previous</button>
            <span>Page {page} of {Math.ceil(total / 20)}</span>
            <button className="btn btn-soft" type="button" disabled={page >= Math.ceil(total / 20)} onClick={() => load(page + 1)}>Next</button>
          </div>
        )}
      </section>
    </>
  );
}
