import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api';
import useAuth from '../context/useAuth';
import useOdishaLocations from '../hooks/useOdishaLocations';

const initialPricing = {
  visitingCharges: '',
  hourlyCharges: '',
  dailyCharges: '',
  emergencyCharges: '',
};

function imageFilesAreValid(files) {
  return Array.from(files).every((file) => (
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024
  ));
}

export default function ProviderRegistrationPage() {
  const { user, registerProvider, setUser } = useAuth();
  const navigate = useNavigate();
  const { districts, cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const [homeDistrict, setHomeDistrict] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [serviceDistrict, setServiceDistrict] = useState('');
  const [serviceCity, setServiceCity] = useState('');
  const [pricing, setPricing] = useState(initialPricing);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api.get('/categories')
      .then(({ data }) => { if (active) setCategories(data.data); })
      .catch((error) => {
        if (active) setCategoryError(error.response?.data?.message || 'Service categories could not be loaded');
      });
    return () => { active = false; };
  }, []);

  if (user) return <Navigate to={`/dashboard/${user.role}`} replace />;

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const skills = String(formData.get('skills') || '').split(',').map((skill) => skill.trim()).filter(Boolean);
    const customServiceName = String(formData.get('customServiceName') || '').trim();
    const customServiceAmount = Number(formData.get('customServiceAmount') || 0);
    const profilePhoto = form.elements.profilePhoto.files[0];
    const workPhotos = form.elements.previousWorkPhotos.files;
    if (!skills.length) return toast.error('Add at least one professional skill');
    if (profilePhoto && !imageFilesAreValid([profilePhoto])) return toast.error('Profile photo must be JPEG, PNG, or WebP under 5 MB');
    if (workPhotos.length > 5 || !imageFilesAreValid(workPhotos)) return toast.error('Choose up to five JPEG, PNG, or WebP work photos under 5 MB each');

    const payload = {
      name: formData.get('name'),
      dateOfBirth: formData.get('dateOfBirth'),
      phone: formData.get('phone'),
      email: formData.get('email'),
      password: formData.get('password'),
      address: {
        street: formData.get('street'),
        locality: formData.get('locality'),
        city: homeCity,
        district: homeDistrict,
        state: 'Odisha',
        pinCode: formData.get('pinCode'),
      },
      category: formData.get('category'),
      subcategory: formData.get('subcategory'),
      skills,
      experience: Number(formData.get('experience')),
      workDescription: formData.get('workDescription'),
      city: serviceCity,
      district: serviceDistrict,
      serviceRadius: Number(formData.get('serviceRadius')),
      pricing: {
        ...Object.fromEntries(Object.entries(pricing).map(([key, value]) => [key, Number(value || 0)])),
        customServiceCharges: customServiceName ? [{ name: customServiceName, amount: customServiceAmount }] : [],
      },
      termsAccepted: formData.get('termsAccepted') === 'on',
    };

    setSubmitting(true);
    try {
      await registerProvider(payload);
      const uploadErrors = [];
      if (profilePhoto) {
        const photo = new FormData();
        photo.append('image', profilePhoto);
        try {
          const { data } = await api.post('/users/profile/image', photo);
          setUser((current) => ({ ...current, profileImage: data.data.profileImage }));
        } catch (error) {
          uploadErrors.push(error.response?.data?.message || 'Profile photo upload failed');
        }
      }
      if (workPhotos.length) {
        const photos = new FormData();
        Array.from(workPhotos).forEach((file) => photos.append('images', file));
        try {
          await api.post('/providers/portfolio/images', photos);
        } catch (error) {
          uploadErrors.push(error.response?.data?.message || 'Work photo upload failed');
        }
      }
      if (uploadErrors.length) toast.error(`Registration submitted. ${uploadErrors.join('; ')}. Add these later from your profile.`);
      else toast.success('Provider registration submitted. Complete verification from your dashboard.');
      navigate('/dashboard/provider');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to submit provider registration');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page provider-registration-page">
      <Link className="brand auth-brand" to="/"><span>NEED</span>HUB</Link>
      <form className="auth-card provider-registration-card" onSubmit={submit}>
        <h1>Join as a service provider</h1>
        <p>Set up your professional account. Your profile remains pending until NEEDHUB admin review.</p>

        <h2>Personal information</h2>
        <div className="provider-form-grid">
          <label>Full name<input name="name" required minLength={2} maxLength={80} /></label>
          <label>Date of birth<input name="dateOfBirth" type="date" required /></label>
          <label>Phone<input name="phone" type="tel" required minLength={7} maxLength={20} autoComplete="tel" /></label>
          <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
          <label>Password<input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" /></label>
          <label>Profile photo<input name="profilePhoto" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          <label>Street address<input name="street" required minLength={3} maxLength={160} /></label>
          <label>Locality / area<input name="locality" maxLength={120} /></label>
          <label>Home district<select required disabled={locationsLoading || Boolean(locationsError)} value={homeDistrict} onChange={(event) => { setHomeDistrict(event.target.value); setHomeCity(''); }}><option value="">Select district</option>{districts.map((district) => <option key={district.name} value={district.name}>{district.name}</option>)}</select></label>
          <label>Home city<select required disabled={!homeDistrict || locationsLoading || Boolean(locationsError)} value={homeCity} onChange={(event) => setHomeCity(event.target.value)}><option value="">Select city</option>{cities.filter((city) => city.district === homeDistrict).map((city) => <option key={city.name} value={city.name}>{city.name}</option>)}</select></label>
          <label>Odisha PIN code<input name="pinCode" required pattern="7[5-7][0-9]{4}" maxLength={6} /></label>
        </div>
        <p className="provider-form-note">Location details are limited to Odisha, matching the current marketplace coverage.</p>

        <h2>Professional information</h2>
        {categoryError && <p className="form-error" role="alert">{categoryError}</p>}
        <div className="provider-form-grid">
          <label>Service category<select name="category" required disabled={!categories.length}><option value="">Select a category</option>{categories.map((category) => <option key={category._id} value={category.name}>{category.name}</option>)}</select></label>
          <label>Subcategory<input name="subcategory" required maxLength={100} /></label>
          <label>Skills (comma separated)<input name="skills" required placeholder="e.g. wiring, installation" /></label>
          <label>Experience in years<input name="experience" type="number" required min="0" max="80" step="1" /></label>
          <label>Work description<textarea name="workDescription" required minLength={20} maxLength={3000} rows={4} /></label>
          <label>Service district<select required disabled={locationsLoading || Boolean(locationsError)} value={serviceDistrict} onChange={(event) => { setServiceDistrict(event.target.value); setServiceCity(''); }}><option value="">Select district</option>{districts.map((district) => <option key={district.name} value={district.name}>{district.name}</option>)}</select></label>
          <label>Service city<select required disabled={!serviceDistrict || locationsLoading || Boolean(locationsError)} value={serviceCity} onChange={(event) => setServiceCity(event.target.value)}><option value="">Select city</option>{cities.filter((city) => city.district === serviceDistrict).map((city) => <option key={city.name} value={city.name}>{city.name}</option>)}</select></label>
          <label>Service radius (km)<input name="serviceRadius" type="number" required min="1" max="250" defaultValue="10" /></label>
          <label>Previous work photos<input name="previousWorkPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple /></label>
        </div>

        <h2>Pricing (INR)</h2>
        <div className="provider-form-grid">
          <label>Visiting charges<input type="number" min="0" step="0.01" value={pricing.visitingCharges} onChange={(event) => setPricing({ ...pricing, visitingCharges: event.target.value })} /></label>
          <label>Hourly charges<input type="number" min="0" step="0.01" value={pricing.hourlyCharges} onChange={(event) => setPricing({ ...pricing, hourlyCharges: event.target.value })} /></label>
          <label>Daily charges<input type="number" min="0" step="0.01" value={pricing.dailyCharges} onChange={(event) => setPricing({ ...pricing, dailyCharges: event.target.value })} /></label>
          <label>Emergency charges<input type="number" min="0" step="0.01" value={pricing.emergencyCharges} onChange={(event) => setPricing({ ...pricing, emergencyCharges: event.target.value })} /></label>
          <label>Custom service name<input name="customServiceName" maxLength={100} /></label>
          <label>Custom service charge<input name="customServiceAmount" type="number" min="0" step="0.01" defaultValue="0" /></label>
        </div>

        <div className="provider-privacy-note">
          <strong>Verification privacy</strong>
          <p>Identity, address, and experience documents are submitted later and stored privately for admin review. NEEDHUB does not ask for Aadhaar, PAN, or income information.</p>
        </div>
        {locationsError && <p className="form-error" role="alert">{locationsError}</p>}
        <label className="checkbox"><input type="checkbox" name="termsAccepted" required /> I agree to the Terms and Privacy Policy</label>
        <button className="btn btn-primary auth-submit" disabled={submitting || Boolean(locationsError) || Boolean(categoryError)}>{submitting ? 'Submitting…' : 'Create provider account'}</button>
        <small className="auth-switch">Already registered? <Link to="/provider/login">Provider sign in</Link></small>
        <small className="auth-switch">Looking for a service? <Link to="/register">Create a customer account</Link></small>
      </form>
    </main>
  );
}
