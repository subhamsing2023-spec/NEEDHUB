import { useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowRight } from 'lucide-react';
import api from '../../api';

export default function ContactForm() {
  const [sending, setSending] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    setSending(true);
    try {
      await api.post('/contact', payload);
      form.reset();
      toast.success('Your message has been received');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send your message');
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="contact-form" onSubmit={submit}>
      <div className="contact-form-grid">
        <label>Name<input name="name" required maxLength={80} autoComplete="name" /></label>
        <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
      </div>
      <label>Subject<input name="subject" required maxLength={120} /></label>
      <label>Message<textarea name="message" required minLength={10} maxLength={3000} rows={5} /></label>
      <button className="btn btn-primary" disabled={sending}>
        {sending ? 'Sending…' : 'Send message'} <ArrowRight size={16} />
      </button>
    </form>
  );
}
