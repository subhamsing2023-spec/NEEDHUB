import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Circle, LockKeyhole, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import useOdishaLocations from '../../hooks/useOdishaLocations';
import DashboardHeader from './DashboardHeader';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const documentTypes = ['aadhaar', 'pan'];

function dateValue(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

function splitList(value) {
  return String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
}

export default function ProviderProfileCompletion() {
  const { districts, cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();
  const [provider, setProvider] = useState(null);
  const [account, setAccount] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [documentBusy, setDocumentBusy] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInput = useRef(null);

  const refresh = async () => {
    const [profileResponse, accountResponse] = await Promise.all([
      api.get('/providers/me/profile'),
      api.get('/users/profile'),
    ]);
    setProvider(profileResponse.data.data);
    setAccount(accountResponse.data.data);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/providers/me/profile'), api.get('/users/profile'), api.get('/categories')])
      .then(([profileResponse, accountResponse, categoryResponse]) => {
        if (!active) return;
        setProvider(profileResponse.data.data);
        setAccount(accountResponse.data.data);
        setCategories(categoryResponse.data.data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Provider profile could not be loaded');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const category = String(data.get('category') || '');
    const district = String(data.get('district') || '');
    const city = String(data.get('city') || '');
    const serviceDistrict = String(data.get('serviceDistrict') || '');
    const serviceCity = String(data.get('serviceCity') || '');
    const payload = {
      name: data.get('name'),
      dateOfBirth: data.get('dateOfBirth'),
      address: {
        street: data.get('street'),
        locality: data.get('locality'),
        city,
        district,
        pinCode: data.get('pinCode'),
        state: 'Odisha',
      },
      categories: category ? [category] : [],
      subcategory: data.get('subcategory'),
      skills: splitList(data.get('skills')),
      experience: data.get('experience') ? Number(data.get('experience')) : undefined,
      workDescription: data.get('workDescription'),
      workingDays: data.getAll('workingDays'),
      city: serviceCity,
      district: serviceDistrict,
      serviceAreas: serviceCity ? [serviceCity] : [],
      serviceRadius: data.get('serviceRadius') ? Number(data.get('serviceRadius')) : undefined,
      pricing: {
        ...provider.pricing,
        hourlyCharges: Number(data.get('hourlyCharges') || 0),
        dailyCharges: Number(data.get('dailyCharges') || 0),
        weeklyCharges: Number(data.get('weeklyCharges') || 0),
        emergencyCharges: Number(data.get('emergencyCharges') || 0),
      },
    };
    setSaving(true);
    try {
      const { data: response } = await api.put('/providers/profile', payload);
      setProvider(response.data);
      if (response.data.userId) setAccount(response.data.userId);
      toast.success('Profile details saved');
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast.error('Choose a JPEG, PNG, or WebP profile photo under 5 MB');
      event.target.value = '';
      return;
    }
    const formData = new FormData();
    formData.append('image', file);
    setPhotoBusy(true);
    try {
      await api.post('/users/profile/image', formData);
      await refresh();
      toast.success('Profile photo updated');
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Profile photo upload failed');
    } finally {
      setPhotoBusy(false);
      event.target.value = '';
    }
  };

  const uploadDocument = async (event, type) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.elements.document.files[0];
    if (!file) return toast.error('Choose a document to upload');
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      return toast.error('Choose a PDF, JPEG, PNG, or WebP document under 5 MB');
    }
    const formData = new FormData();
    formData.append('verificationType', type);
    formData.append('documents', file);
    setDocumentBusy(type);
    try {
      const { data } = await api.post('/providers/verification/documents', formData);
      setProvider(data.data);
      form.reset();
      toast.success(`${type.toUpperCase()} document uploaded privately`);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Document upload failed');
    } finally {
      setDocumentBusy('');
    }
  };

  const submitVerification = async () => {
    setSaving(true);
    try {
      const { data } = await api.post('/providers/verification');
      setProvider(data.data);
      toast.success('Verification submitted for admin review');
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Complete your profile and submit both documents first');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="loading">Loading your provider profile…</div>;
  if (error || !provider || !account) return <section className="dashboard-section profile-error" role="alert"><h2>Profile is unavailable</h2><p>{error || 'No profile data was returned.'}</p></section>;

  const completion = provider.profileCompletion || { sections: [], percentage: 0, missing: [] };
  const verificationStatus = provider.verificationStatus || 'not_submitted';
  const address = account.address || {};
  const verificationLabel = {
    not_submitted: 'Not submitted',
    Pending: 'In review',
    Verified: 'Approved',
    Rejected: 'Needs changes',
  }[verificationStatus] || verificationStatus;
  const documentsByType = (type) => provider.verificationChecks?.[type] || 'Not submitted';

  return (
    <div className="provider-completion-page">
      <DashboardHeader title="Complete your provider profile" subtitle="Finish each section before your profile can be reviewed and discovered by customers." />
      <section className="provider-progress-card" aria-label="Profile completion">
        <div className="provider-progress-heading">
          <div><span className="kicker">Your progress</span><h2>{completion.percentage}% complete</h2></div>
          <span className={`provider-review-status ${verificationStatus.toLowerCase().replace('_', '-')}`}><ShieldCheck size={16} /> {verificationLabel}</span>
        </div>
        <div className="provider-progress-track" role="progressbar" aria-valuenow={completion.percentage} aria-valuemin="0" aria-valuemax="100">
          <span style={{ width: `${completion.percentage}%` }} />
        </div>
        <div className="provider-progress-sections">
          {completion.sections.map((section) => <div key={section.key} className={section.complete ? 'complete' : ''}>
            {section.complete ? <Check size={16} /> : <Circle size={16} />}
            <span>{section.label}</span>
            <small>{section.complete ? 'Complete' : 'Pending'}</small>
          </div>)}
        </div>
        {completion.missing.length > 0 && <p className="provider-missing-info">Still needed: {completion.missing.join(', ')}.</p>}
        {verificationStatus === 'Rejected' && <div className="provider-rejection-reason" role="alert"><strong>Changes requested by NEEDHUB</strong><p>{provider.verificationRejectionReason || 'Please review your information and documents, then submit again.'}</p></div>}
      </section>

      <form className="provider-completion-form" onSubmit={saveProfile}>
        <section className="provider-completion-section">
          <div className="provider-completion-title"><span>01</span><div><h2>Personal information</h2><p>Tell us how customers and our review team can identify and contact you.</p></div></div>
          <div className="provider-avatar-upload">
            <div className="provider-avatar-preview">{account.profileImage ? <img src={account.profileImage} alt="Your profile" /> : <Camera aria-hidden="true" />}</div>
            <div><strong>Profile photo</strong><small>JPEG, PNG or WebP, up to 5 MB</small></div>
            <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} hidden />
            <button type="button" className="btn btn-soft" disabled={photoBusy} onClick={() => photoInput.current?.click()}>{photoBusy ? 'Uploading…' : 'Upload photo'}</button>
          </div>
          <div className="provider-completion-grid">
            <label>Full name<input name="name" defaultValue={account.name || ''} maxLength={80} /></label>
            <label>Date of birth<input name="dateOfBirth" type="date" defaultValue={dateValue(provider.dateOfBirth)} /></label>
            <label>Email address<input value={account.email || ''} type="email" disabled /></label>
            <label>Phone number<input value={account.phone || ''} type="tel" disabled /></label>
            <label>Full address<input name="street" defaultValue={address.street || ''} maxLength={160} placeholder="House number and street" /></label>
            <label>Locality<input name="locality" defaultValue={address.locality || ''} maxLength={120} /></label>
            <label>District<select key={`home-district-${locationsLoading}`} name="district" defaultValue={address.district || ''} disabled={locationsLoading || Boolean(locationsError)}><option value="">Select district</option>{districts.map((district) => <option key={district.name} value={district.name}>{district.name}</option>)}</select></label>
            <label>City / town<select key={`home-city-${locationsLoading}`} name="city" defaultValue={address.city || ''} disabled={locationsLoading || Boolean(locationsError)}><option value="">Select city</option>{cities.map((city) => <option key={city.name} value={city.name}>{city.name}</option>)}</select></label>
            <label>PIN code<input name="pinCode" defaultValue={address.pinCode || ''} inputMode="numeric" pattern="7[5-7][0-9]{4}" maxLength={6} /></label>
          </div>
          {locationsError && <p className="form-error" role="alert">{locationsError}</p>}
        </section>

        <section className="provider-completion-section">
          <div className="provider-completion-title"><span>02</span><div><h2>Professional information</h2><p>Help customers understand the services and experience you offer.</p></div></div>
          <div className="provider-completion-grid">
            <label>Service category<select name="category" defaultValue={provider.categories?.[0] || ''}><option value="">Select category</option>{categories.map((category) => <option key={category._id} value={category.name}>{category.name}</option>)}</select></label>
            <label>Subcategory<input name="subcategory" defaultValue={provider.subcategory || ''} maxLength={100} /></label>
            <label>Skills (comma separated)<input name="skills" defaultValue={provider.skills?.join(', ') || ''} placeholder="e.g. installation, repairs" /></label>
            <label>Years of experience<input name="experience" type="number" min="0" max="80" step="1" defaultValue={provider.experience ?? ''} /></label>
            <label className="provider-description-field">Professional description<textarea name="workDescription" rows="4" maxLength={3000} defaultValue={provider.workDescription || provider.bio || ''} placeholder="Describe your professional experience and work." /></label>
            <label>Service district<select key={`service-district-${locationsLoading}`} name="serviceDistrict" defaultValue={provider.district || ''} disabled={locationsLoading || Boolean(locationsError)}><option value="">Select district</option>{districts.map((district) => <option key={district.name} value={district.name}>{district.name}</option>)}</select></label>
            <label>Service city<select key={`service-city-${locationsLoading}`} name="serviceCity" defaultValue={provider.city || ''} disabled={locationsLoading || Boolean(locationsError)}><option value="">Select city</option>{cities.map((city) => <option key={city.name} value={city.name}>{city.name}</option>)}</select></label>
            <label>Service radius (km)<input name="serviceRadius" type="number" min="1" max="250" defaultValue={provider.serviceRadius || ''} /></label>
          </div>
          <fieldset className="provider-working-days"><legend>Working days</legend>{days.map((day) => <label key={day}><input type="checkbox" name="workingDays" value={day} defaultChecked={provider.workingDays?.includes(day)} />{day.slice(0, 3)}</label>)}</fieldset>
        </section>

        <section className="provider-completion-section">
          <div className="provider-completion-title"><span>03</span><div><h2>Pricing</h2><p>Set the charges that apply to your services (INR).</p></div></div>
          <div className="provider-completion-grid">
            <label>Hourly charges<input name="hourlyCharges" type="number" min="0" step="0.01" defaultValue={provider.pricing?.hourlyCharges || 0} /></label>
            <label>Daily charges<input name="dailyCharges" type="number" min="0" step="0.01" defaultValue={provider.pricing?.dailyCharges || 0} /></label>
            <label>Weekly charges<input name="weeklyCharges" type="number" min="0" step="0.01" defaultValue={provider.pricing?.weeklyCharges || 0} /></label>
            <label>Emergency charges<input name="emergencyCharges" type="number" min="0" step="0.01" defaultValue={provider.pricing?.emergencyCharges || 0} /></label>
          </div>
        </section>

        <div className="provider-completion-actions">
          <button className="btn btn-primary" type="submit" disabled={saving || locationsLoading || Boolean(locationsError)}>{saving ? 'Saving…' : 'Save profile details'}</button>
        </div>
      </form>

      <section className="provider-completion-section provider-documents-section">
        <div className="provider-completion-title"><span>04</span><div><h2>Identity verification</h2><p>Documents are stored privately and accessible only to authorized admins.</p></div></div>
        <div className="provider-document-grid">
          {documentTypes.map((type) => <form key={type} className="provider-document-card" onSubmit={(event) => uploadDocument(event, type)}>
            <div><ShieldCheck size={19} /><strong>{type.toUpperCase()} document</strong><span className={documentsByType(type) === 'Verified' ? 'verified' : ''}>{documentsByType(type)}</span></div>
            <label>Choose document<input name="document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required /></label>
            <small>PDF, JPEG, PNG or WebP · up to 5 MB</small>
            <button className="btn btn-soft" type="submit" disabled={documentBusy === type}>{documentBusy === type ? 'Uploading…' : `Upload ${type.toUpperCase()} privately`}</button>
          </form>)}
        </div>
        <div className="provider-secure-note"><LockKeyhole size={17} /><span>Documents use authenticated private storage and are not exposed on public provider profiles.</span></div>
        <div className="provider-submit-review">
          <div><strong>Verification submission</strong><p>{verificationStatus === 'Pending' ? 'Your documents are with the NEEDHUB admin team for review.' : verificationStatus === 'Verified' ? 'Your verification has been approved.' : 'Submit your completed profile and documents for admin review.'}</p></div>
          <button className="btn btn-primary" type="button" onClick={submitVerification} disabled={saving || verificationStatus === 'Pending' || verificationStatus === 'Verified'}>{verificationStatus === 'Rejected' ? 'Resubmit for review' : 'Submit for review'}</button>
        </div>
      </section>

      <section className="provider-completion-section provider-payout-section">
        <div className="provider-completion-title"><span>05</span><div><h2>Payment information</h2><p>Set up payout details only through a secure payment-provider workflow.</p></div></div>
        <div className="provider-secure-note"><LockKeyhole size={17} /><span>NEEDHUB does not currently process payouts. Bank or identity payment details are not collected or stored here; secure payout setup will be available when payment processing is enabled.</span></div>
      </section>
    </div>
  );
}
