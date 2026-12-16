import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api';
import useAuth from '../context/useAuth';
import MarketplaceLayout from '../layouts/MarketplaceLayout';

const feedbackCategories = ['Products', 'Services', 'Platform', 'Support', 'Other'];
const fetchPublishedReviews = () => api.get('/feedback').then(({ data }) => data.data);

export default function FeedbackPage() {
  const { user } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rating, setRating] = useState(5);

  const retryReviews = () => {
    setLoading(true);
    setLoadError('');
    fetchPublishedReviews().then(setReviews)
      .catch((error) => setLoadError(error.response?.data?.message || 'Published feedback could not be loaded'))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    let active = true;
    fetchPublishedReviews()
      .then((items) => { if (active) setReviews(items); })
      .catch((error) => { if (active) setLoadError(error.response?.data?.message || 'Published feedback could not be loaded'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    const form = event.currentTarget;
    try {
      await api.post('/feedback', {
        rating,
        category: form.category.value,
        message: form.message.value,
      });
      form.reset();
      setRating(5);
      toast.success('Thanks! Your feedback was submitted for review.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to submit your feedback');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MarketplaceLayout>
      <main className="page-shell feedback-page">
        <header className="feedback-page-heading"><span className="kicker">Your voice matters</span><h1>Feedback & reviews</h1><p>Share your experience with NEEDHUB. Reviews appear publicly only after moderation.</p></header>
        <div className="feedback-page-layout">
          <section className="feedback-form-card">
            <div className="feedback-form-heading"><span><MessageSquare /></span><div><h2>Share your experience</h2><p>Your feedback helps us improve NEEDHUB in Odisha.</p></div></div>
            {user ? <form onSubmit={submit}>
              <fieldset className="rating-fieldset"><legend>Your rating</legend>
                <div className="rating-picker" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value > 1 ? 's' : ''}`} onClick={() => setRating(value)}><Star fill={value <= rating ? 'currentColor' : 'none'} /></button>)}
                </div>
              </fieldset>
              <label>Feedback category<select name="category" required defaultValue="Platform">{feedbackCategories.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>Your feedback<textarea name="message" rows={6} required minLength={10} maxLength={1500} placeholder="Tell us what went well or what we could improve." /></label>
              <p className="feedback-moderation-note">Your review will be visible after it is reviewed and published.</p>
              <button className="btn btn-primary" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit feedback'}</button>
            </form> : <div className="login-prompt"><p>Sign in to share your feedback.</p><Link className="btn btn-primary" to="/login">Sign in</Link></div>}
          </section>
          <section className="published-feedback">
            <div className="section-title"><div><span className="kicker">Published by NEEDHUB</span><h2>Community reviews</h2></div><span>{reviews.length}</span></div>
            {loading ? <div className="loading">Loading published reviews…</div> : loadError ? <div className="empty-inline" role="alert">{loadError}<button type="button" className="text-button" onClick={retryReviews}>Try again</button></div> : reviews.length ? reviews.map((review) => (
              <article className="published-review" key={review._id}>
                <div className="published-review-header"><strong>{review.userId?.name || 'NEEDHUB member'}</strong><span>{Array.from({ length: review.rating }, (_, index) => <Star key={index} size={15} fill="currentColor" />)}</span></div>
                <p>{review.message}</p><small>{review.category} · {new Date(review.createdAt).toLocaleDateString()}</small>
              </article>
            )) : <div className="empty-inline">No reviews published yet. Submitted feedback is reviewed before appearing here.</div>}
          </section>
        </div>
      </main>
    </MarketplaceLayout>
  );
}
