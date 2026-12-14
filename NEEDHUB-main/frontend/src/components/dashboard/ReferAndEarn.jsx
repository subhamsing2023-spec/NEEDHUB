import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ChevronDown, ChevronUp, Copy, Gift, Users, CheckCircle2, IndianRupee } from 'lucide-react';
import api from '../../api';

const FAQS = [
  {
    q: 'Who can participate in the Refer & Earn programme?',
    a: 'Any registered NEEDHUB customer with an active account can refer friends and earn rewards.',
  },
  {
    q: 'When will I receive my ₹50 reward?',
    a: 'Your reward is credited to your NEEDHUB wallet immediately after your referred friend completes their first booking successfully.',
  },
  {
    q: 'Does my friend also get a reward?',
    a: 'Yes! Your friend receives ₹50 in their NEEDHUB wallet when they complete their first booking after registering with your referral link.',
  },
  {
    q: 'Is there a limit on how many people I can refer?',
    a: 'There is no limit. You can invite as many friends as you like and earn ₹50 for each successful referral.',
  },
  {
    q: 'What counts as a successful referral?',
    a: 'A referral is successful when the person you invited registers using your referral link or code AND their first booked service reaches the Completed status.',
  },
  {
    q: 'Can I refer myself using another account?',
    a: 'No. Self-referrals and fraudulent referrals are automatically detected and disqualified. Only genuine new users who complete a real service booking qualify for rewards.',
  },
  {
    q: 'How can I use my wallet balance?',
    a: 'Your NEEDHUB wallet balance can be applied toward future service bookings once the payment feature is fully launched.',
  },
];

const HOW_IT_WORKS = [
  { icon: Gift, title: 'Invite your friends', desc: 'Share your unique referral link or code with friends and family.' },
  { icon: Users, title: 'Friend registers', desc: 'Your friend signs up on NEEDHUB using your referral link or code.' },
  { icon: CheckCircle2, title: 'First booking completed', desc: 'Your friend books a service and it gets successfully completed.' },
  { icon: IndianRupee, title: 'Both earn ₹50', desc: 'You and your friend each receive ₹50 credited to your NEEDHUB wallets.' },
];

export default function ReferAndEarn() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [referralRes, walletRes] = await Promise.all([
          api.get('/referral/my'),
          api.get('/wallet/my'),
        ]);
        setData({
          ...referralRes.data.data,
          walletBalance: walletRes.data.data.balance,
          transactions: walletRes.data.data.transactions,
        });
      } catch (error) {
        toast.error(error.response?.data?.message || 'Unable to load referral data');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const copyCode = () => {
    if (!data?.referralCode) return;
    navigator.clipboard.writeText(data.referralCode)
      .then(() => toast.success('Referral code copied!'))
      .catch(() => toast.error('Could not copy to clipboard'));
  };

  const copyLink = () => {
    if (!data?.referralLink) return;
    navigator.clipboard.writeText(data.referralLink)
      .then(() => toast.success('Referral link copied!'))
      .catch(() => toast.error('Could not copy to clipboard'));
  };

  const shareWhatsApp = () => {
    if (!data?.referralLink) return;
    const text = encodeURIComponent(
      `Join me on NEEDHUB — Odisha's trusted local services platform! Use my referral link to sign up and we both get ₹50 when you complete your first booking. ${data.referralLink}`,
    );
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const shareNative = async () => {
    if (!data?.referralLink) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join NEEDHUB',
          text: `Use my referral code ${data.referralCode} to sign up on NEEDHUB and we both earn ₹50!`,
          url: data.referralLink,
        });
      } catch {
        // User cancelled share — do nothing
      }
    } else {
      copyLink();
    }
  };

  if (loading) return <div className="loading">Loading referral data...</div>;
  if (!data) return null;

  const { referralCode, referralLink, rewardAmount, stats, referrals, walletBalance, transactions } = data;

  return (
    <div className="refer-earn-page">

      {/* ── Banner ── */}
      <div className="refer-banner">
        <div className="refer-banner-content">
          <Gift size={42} className="refer-banner-icon" />
          <div>
            <h1 className="refer-banner-heading">Invite Friends &amp; Earn Rewards</h1>
            <p className="refer-banner-sub">
              Share NEEDHUB with friends. When they complete their first booking,
              you <em>both</em> earn <strong>₹{rewardAmount}</strong> added to your wallet.
            </p>
          </div>
        </div>
        <div className="refer-reward-pill">
          <span className="refer-reward-label">You earn</span>
          <strong className="refer-reward-amount">₹{rewardAmount}</strong>
          <span className="refer-reward-label">per referral</span>
        </div>
      </div>

      {/* ── Referral Code & Share ── */}
      <section className="dashboard-section refer-share-section">
        <h2 className="refer-section-title">Your Referral Code</h2>

        <div className="refer-code-row">
          <div className="refer-code-box">
            <span className="refer-code-label">Code</span>
            <strong className="refer-code-value">{referralCode}</strong>
          </div>
          <button className="btn btn-soft refer-copy-btn" onClick={copyCode} type="button">
            <Copy size={15} /> Copy code
          </button>
        </div>

        <div className="refer-link-row">
          <input
            className="refer-link-input"
            readOnly
            value={referralLink}
            aria-label="Referral link"
            onFocus={(e) => e.target.select()}
          />
          <button className="btn btn-soft" type="button" onClick={copyLink}>
            <Copy size={15} /> Copy link
          </button>
        </div>

        <div className="refer-share-buttons">
          <button className="btn btn-primary refer-share-btn" type="button" onClick={shareNative}>
            <Gift size={16} /> Share Invite Link
          </button>
          <button className="btn refer-whatsapp-btn" type="button" onClick={shareWhatsApp}>
            <svg viewBox="0 0 24 24" fill="currentColor" width="17" height="17" aria-hidden="true">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
              <path d="M12 0C5.373 0 0 5.373 0 12c0 2.136.564 4.133 1.546 5.861L0 24l6.336-1.521A11.942 11.942 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.806 9.806 0 01-5.034-1.384l-.361-.214-3.74.898.941-3.639-.235-.374A9.773 9.773 0 012.18 12c0-5.42 4.4-9.818 9.82-9.818 5.421 0 9.82 4.398 9.82 9.818 0 5.421-4.399 9.818-9.82 9.818z"/>
            </svg>
            Share on WhatsApp
          </button>
        </div>
      </section>

      {/* ── Stats ── */}
      <div className="refer-stats-grid">
        {[
          { label: 'Total Referrals', value: stats.totalReferrals, icon: Users, color: '#246bfd' },
          { label: 'Successful Referrals', value: stats.successfulReferrals, icon: CheckCircle2, color: '#20a66a' },
          { label: 'Total Rewards Earned', value: `₹${stats.totalRewardsEarned}`, icon: IndianRupee, color: '#f59e0b' },
          { label: 'Wallet Balance', value: `₹${walletBalance}`, icon: Gift, color: '#8b5cf6' },
        ].map(({ label, value, icon: Icon, color }) => (
          <article className="stat-card refer-stat-card" key={label}>
            <span style={{ color, background: `${color}18` }}><Icon /></span>
            <div>
              <small>{label}</small>
              <strong className="refer-stat-value">{value}</strong>
            </div>
          </article>
        ))}
      </div>

      {/* ── How It Works ── */}
      <section className="dashboard-section refer-how-section">
        <h2 className="refer-section-title">How It Works</h2>
        <div className="refer-steps-grid">
          {HOW_IT_WORKS.map(({ icon: Icon, title, desc }, i) => (
            <div className="refer-step" key={title}>
              <div className="refer-step-num">{i + 1}</div>
              <div className="refer-step-icon"><Icon size={22} /></div>
              <strong className="refer-step-title">{title}</strong>
              <p className="refer-step-desc">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Referral History ── */}
      <section className="dashboard-section">
        <div className="section-title">
          <h2>Referral History</h2>
          <span>{referrals.length} invited</span>
        </div>
        {referrals.length ? (
          <div className="refer-history-list">
            {referrals.map((item) => (
              <div className="list-row refer-history-row" key={item._id}>
                <div>
                  <strong>{item.referredUser?.name || 'Registered user'}</strong>
                  <small>
                    {item.referredUser?.email || '—'}
                    {' · '}
                    Joined {new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </small>
                </div>
                <span className={`status ${item.status === 'rewarded' ? 'confirmed' : item.status === 'registered' ? 'accepted' : ''}`}>
                  {item.status === 'rewarded' ? 'Rewarded' : item.status === 'registered' ? 'Registered' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-inline">
            No referrals yet. Share your code to get started!
          </div>
        )}
      </section>

      {/* ── Wallet Transactions ── */}
      {transactions && transactions.length > 0 && (
        <section className="dashboard-section">
          <div className="section-title">
            <h2>Wallet Transactions</h2>
            <span>Balance: ₹{walletBalance}</span>
          </div>
          <div className="refer-history-list">
            {transactions.map((tx, i) => (
              <div className="list-row" key={tx._id || i}>
                <div>
                  <strong style={{ color: tx.type === 'credit' ? '#20a66a' : '#c83d43' }}>
                    {tx.type === 'credit' ? '+' : '−'}₹{tx.amount}
                  </strong>
                  <small>{tx.description}</small>
                </div>
                <small className="muted">
                  {new Date(tx.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </small>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── FAQ ── */}
      <section className="dashboard-section refer-faq-section">
        <h2 className="refer-section-title">Frequently Asked Questions</h2>
        <div className="refer-faq-list">
          {FAQS.map((faq, i) => {
            const isOpen = openFaq === i;
            return (
              <div className={`refer-faq-item${isOpen ? ' open' : ''}`} key={i}>
                <button
                  className="refer-faq-question"
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : i)}
                  aria-expanded={isOpen}
                >
                  <span>{faq.q}</span>
                  {isOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                </button>
                {isOpen && <p className="refer-faq-answer">{faq.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

    </div>
  );
}
