import { useEffect, useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api';
import useAuth from '../context/useAuth';

const initialForm = { name: '', dateOfBirth: '', email: '', phone: '', password: '', category: '', termsAccepted: false };
const phonePattern = /^\+?[0-9()\-\s]{7,20}$/;
const maximumBirthDate = (() => {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 18);
  return date.toISOString().slice(0, 10);
})();

function isValidPhone(value) {
  const digits = value.replace(/\D/g, '').length;
  return phonePattern.test(value.trim()) && digits >= 7 && digits <= 15;
}

function isAdultDate(value) {
  if (!value) return false;
  const date = new Date(`${value}T00:00:00`);
  const minimumDate = new Date();
  minimumDate.setHours(0, 0, 0, 0);
  minimumDate.setFullYear(minimumDate.getFullYear() - 18);
  return !Number.isNaN(date.getTime()) && date <= minimumDate;
}

export default function ProviderRegistrationForm({ onSubmittingChange }) {
  const { registerProvider } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const [catLoading, setCatLoading] = useState(true);
  const [touched, setTouched] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setCatLoading(true);
    api.get('/categories')
      .then(({ data }) => {
        if (!active) return;
        const list = data.data || [];
        setCategories(list);
        if (!list.length) setCategoryError('No service categories are available yet. Please try again later.');
      })
      .catch((error) => {
        if (active) setCategoryError(error.response?.data?.message || 'Service categories could not be loaded. Check your connection and refresh.');
      })
      .finally(() => { if (active) setCatLoading(false); });
    return () => { active = false; };
  }, []);

  const errors = {
    name: form.name.trim().length < 2 ? 'Enter your full name.' : '',
    dateOfBirth: isAdultDate(form.dateOfBirth) ? '' : 'You must be at least 18 years old.',
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? '' : 'Enter a valid email address.',
    phone: isValidPhone(form.phone) ? '' : 'Enter a valid phone number.',
    password: form.password.length >= 8 && form.password.length <= 128 ? '' : 'Password must be 8–128 characters.',
    category: form.category ? '' : 'Choose a service category.',
  };
  const isValid = Object.values(errors).every((message) => !message)
    && Boolean(form.category)
    && form.termsAccepted
    && !categoryError
    && !catLoading;
  const update = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };
  const showError = (name) => touched[name] && errors[name];
  const submit = async (event) => {
    event.preventDefault();
    setTouched(Object.fromEntries(Object.keys(errors).map((key) => [key, true])));
    if (!isValid) return;
    setSubmitting(true);
    onSubmittingChange(true);
    try {
      await registerProvider({
        name: form.name.trim(),
        dateOfBirth: form.dateOfBirth,
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        category: form.category,
        termsAccepted: form.termsAccepted,
      });
      toast.success('Welcome to NEEDHUB. Complete your provider profile from the dashboard.');
      navigate('/dashboard/provider');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to create your provider account');
    } finally {
      setSubmitting(false);
      onSubmittingChange(false);
    }
  };

  return (
    <form className="auth-role-panel provider-registration-form" onSubmit={submit} noValidate>
      {categoryError && <p className="form-error" role="alert">{categoryError}</p>}
      <div className="provider-form-grid">
        <label htmlFor="provider-name">Full name
          <input id="provider-name" name="name" autoComplete="name" maxLength={80} required value={form.name} onChange={update} onBlur={() => setTouched((current) => ({ ...current, name: true }))} aria-invalid={Boolean(showError('name'))} />
          {showError('name') && <small className="form-error">{errors.name}</small>}
        </label>
        <label htmlFor="provider-dob">Date of birth
          <input id="provider-dob" name="dateOfBirth" type="date" max={maximumBirthDate} required value={form.dateOfBirth} onChange={update} onBlur={() => setTouched((current) => ({ ...current, dateOfBirth: true }))} aria-invalid={Boolean(showError('dateOfBirth'))} />
          {showError('dateOfBirth') && <small className="form-error">{errors.dateOfBirth}</small>}
        </label>
        <label htmlFor="provider-email">Email address
          <input id="provider-email" name="email" type="email" autoComplete="email" maxLength={254} required value={form.email} onChange={update} onBlur={() => setTouched((current) => ({ ...current, email: true }))} aria-invalid={Boolean(showError('email'))} />
          {showError('email') && <small className="form-error">{errors.email}</small>}
        </label>
        <label htmlFor="provider-phone">Phone number
          <input id="provider-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} required value={form.phone} onChange={update} onBlur={() => setTouched((current) => ({ ...current, phone: true }))} aria-invalid={Boolean(showError('phone'))} />
          {showError('phone') && <small className="form-error">{errors.phone}</small>}
        </label>
        <label htmlFor="provider-password">Password
          <span className="provider-password-input">
            <input id="provider-password" name="password" type={showPassword ? 'text' : 'password'} aria-label="Password" autoComplete="new-password" minLength={8} maxLength={128} required value={form.password} onChange={update} onBlur={() => setTouched((current) => ({ ...current, password: true }))} aria-invalid={Boolean(showError('password'))} />
            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff /> : <Eye />}</button>
          </span>
          {showError('password') && <small className="form-error">{errors.password}</small>}
        </label>
        <label htmlFor="provider-category">Service category
          <select id="provider-category" name="category" required value={form.category} onChange={update} onBlur={() => setTouched((current) => ({ ...current, category: true }))} disabled={catLoading || Boolean(categoryError)} aria-invalid={Boolean(showError('category'))}>
            <option value="">{catLoading ? 'Loading categories…' : 'Select a category'}</option>
            {categories.map((category) => <option key={category._id} value={category.name}>{category.name}</option>)}
          </select>
          {showError('category') && <small className="form-error">{errors.category}</small>}
        </label>
      </div>
      <label className="checkbox provider-terms"><input type="checkbox" name="termsAccepted" checked={form.termsAccepted} onChange={update} required /> I agree to the NEEDHUB Terms &amp; Conditions.</label>
      <button className="btn btn-primary auth-submit" type="submit" disabled={!isValid || submitting}>
        {submitting ? <><span className="provider-submit-spinner" /> Creating account…</> : 'Create Provider Account'}
      </button>
      <div className="provider-privacy-note"><ShieldCheck aria-hidden="true" /><span>Your password is securely protected. Verification is completed later from your private dashboard.</span></div>
    </form>
  );
}
