import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BadgeCheck, CalendarDays, Camera, Check, Edit3, MapPin, Package, ShieldCheck, UserRound } from 'lucide-react';
import api from '../../api';
import useAuth from '../../context/useAuth';
import useOdishaLocations from '../../hooks/useOdishaLocations';

const emptyAddress = { street: '', locality: '', city: '', district: '', state: 'Odisha', pinCode: '' };
const emptyStats = { listings: 0, activeListings: 0, completedBookings: 0 };

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const { districts, cities, loading: locationsLoading, error: locationsError } = useOdishaLocations();
  const [profile, setProfile] = useState(null);
  const [provider, setProvider] = useState(null);
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingPersonal, setEditingPersonal] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [profileResponse, listingsResponse, bookingsResponse] = await Promise.all([
          api.get(user.role === 'customer' ? '/customers/me' : '/users/profile'),
          api.get('/listings/mine'),
          api.get('/bookings/my'),
        ]);
        if (!active) return;
        const currentProfile = profileResponse.data.data;
        setProfile({
          ...currentProfile,
          profileImage: currentProfile.profilePhoto || currentProfile.profileImage || '',
          address: { ...emptyAddress, ...(currentProfile.address || {}) },
        });
        const listings = listingsResponse.data.data;
        setStats({
          listings: listings.length,
          activeListings: listings.filter((listing) => listing.isActive).length,
          completedBookings: bookingsResponse.data.data.filter((booking) => booking.status === 'Completed').length,
        });
        if (user.role === 'provider') {
          const [providerResponse, servicesResponse] = await Promise.all([
            api.get('/providers/me/profile'),
            api.get('/services'),
          ]);
          if (!active) return;
          setProvider(providerResponse.data.data);
          const ownServices = servicesResponse.data.data.filter((service) => service.providerId?.userId?._id === user.id);
          setStats((current) => ({
            ...current,
            listings: current.listings + ownServices.length,
            activeListings: current.activeListings + ownServices.filter((service) => service.isActive).length,
          }));
        }
      } catch (requestError) {
        if (!active) return;
        const message = requestError.response?.data?.message || 'Unable to load profile details';
        setError(message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [user.id, user.role]);

  const updateField = (field, value) => setProfile((current) => ({ ...current, [field]: value }));
  const updateAddress = (field, value) => setProfile((current) => ({
    ...current,
    address: {
      ...current.address,
      [field]: value,
      ...(field === 'district' ? { city: '' } : {}),
      state: 'Odisha',
    },
  }));
  const saveProfile = async (event, saveAddress) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put(user.role === 'customer' ? '/customers/me' : '/users/profile', {
        name: profile.name,
        phone: profile.phone,
        address: profile.address,
      });
      const updatedProfile = data.data;
      setProfile({
        ...updatedProfile,
        profileImage: updatedProfile.profilePhoto || updatedProfile.profileImage || '',
        address: { ...emptyAddress, ...(updatedProfile.address || {}) },
      });
      setUser((current) => ({
        ...current,
        name: updatedProfile.name,
        phone: updatedProfile.phone,
        address: updatedProfile.address,
        profileImage: updatedProfile.profilePhoto || current.profileImage,
      }));
      if (saveAddress) setEditingAddress(false);
      else setEditingPersonal(false);
      toast.success('Profile saved');
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };
  const uploadPicture = async (event) => {
    event.preventDefault();
    const file = event.currentTarget.elements.image.files[0];
    if (!file) return toast.error('Choose an image first');
    const formData = new FormData();
    formData.append('image', file);
    try {
      const { data } = await api.post(user.role === 'customer' ? '/customers/me/photo' : '/users/profile/image', formData);
      const profileImage = data.data.profilePhoto || data.data.profileImage;
      setProfile((current) => ({ ...current, profileImage }));
      setUser((current) => ({ ...current, profileImage }));
      toast.success('Profile picture updated');
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Unable to upload profile picture');
    }
  };

  if (loading) return <div className="loading">Loading your profile…</div>;
  if (error || !profile) return (
    <section className="dashboard-section profile-error" role="alert">
      <h2>Profile is unavailable</h2><p>{error || 'No profile data was returned.'}</p>
    </section>
  );
  const address = profile.address;
  const city = address.city || (provider?.city || '');
  const district = address.district || provider?.district || '';

  return (
    <div className="profile-page">
      <header className="profile-hero-card">
        <div className="profile-avatar">
          {profile.profileImage ? <img src={profile.profileImage} alt={`${profile.name} profile`} /> : <UserRound aria-hidden="true" />}
          <form onSubmit={uploadPicture} className="picture-upload">
            <label htmlFor="profile-picture" title="Update profile picture"><Camera aria-hidden="true" /><span className="sr-only">Choose profile picture</span></label>
            <input id="profile-picture" name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => event.currentTarget.form.requestSubmit()} />
          </form>
        </div>
        <div className="profile-hero-copy">
          <span className="kicker">{user.role} account</span>
          <h1>{profile.name}</h1>
          <p>{profile.email}</p>
          <p>{profile.phone || 'Phone number not added'}</p>
          <span className="profile-location"><MapPin size={16} /> {city && district ? `${city}, ${district}, Odisha` : 'Select your Odisha location'}</span>
          {provider && <span className={`profile-verification ${provider.verificationStatus === 'Verified' ? 'verified' : ''}`}>
            {provider.verificationStatus === 'Verified' ? <BadgeCheck size={16} /> : <ShieldCheck size={16} />}
            Provider {provider.verificationStatus || 'Pending'} status
          </span>}
        </div>
        <button className="btn btn-soft profile-edit-button" onClick={() => { setEditingPersonal(true); setEditingAddress(true); }}>
          <Edit3 size={16} /> Edit profile
        </button>
      </header>

      <section className="profile-card">
        <div className="profile-card-heading"><div><span className="kicker">Your details</span><h2>Personal information</h2></div>
          <button type="button" className="text-button" onClick={() => setEditingPersonal((value) => !value)}>{editingPersonal ? 'Cancel' : 'Edit'}</button>
        </div>
        <form className="profile-grid-form" onSubmit={(event) => saveProfile(event, false)}>
          <label>Full name<input required maxLength={80} disabled={!editingPersonal} value={profile.name || ''} onChange={(event) => updateField('name', event.target.value)} /></label>
          <label>Email address<input type="email" disabled value={profile.email || ''} /></label>
          <label>Phone number<input disabled={!editingPersonal} value={profile.phone || ''} onChange={(event) => updateField('phone', event.target.value)} /></label>
          {editingPersonal && <div className="profile-form-actions"><button className="btn btn-primary" disabled={saving}><Check size={16} /> Save personal info</button></div>}
        </form>
      </section>

      <section className="profile-card">
        <div className="profile-card-heading"><div><span className="kicker">Odisha only</span><h2>Address information</h2></div>
          <button type="button" className="text-button" onClick={() => setEditingAddress((value) => !value)}>{editingAddress ? 'Cancel' : 'Edit'}</button>
        </div>
        {locationsError && <p className="form-error" role="alert">{locationsError}</p>}
        <form className="profile-grid-form" onSubmit={(event) => saveProfile(event, true)}>
          <label>House / street<input disabled={!editingAddress} maxLength={160} value={address.street} onChange={(event) => updateAddress('street', event.target.value)} /></label>
          <label>Locality<input disabled={!editingAddress} maxLength={120} value={address.locality} onChange={(event) => updateAddress('locality', event.target.value)} /></label>
          <label>District<select required disabled={!editingAddress || locationsLoading} value={address.district} onChange={(event) => updateAddress('district', event.target.value)}><option value="">Select Odisha district</option>{districts.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
          <label>City / town<select required disabled={!editingAddress || locationsLoading || !address.district} value={address.city} onChange={(event) => updateAddress('city', event.target.value)}><option value="">Select city or town</option>{cities.filter((item) => item.district === address.district).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
          <label>State<input disabled value="Odisha" /></label>
          <label>PIN code<input disabled={!editingAddress} inputMode="numeric" pattern="7[5-7][0-9]{4}" maxLength={6} value={address.pinCode} onChange={(event) => updateAddress('pinCode', event.target.value)} placeholder="e.g. 751001" /></label>
          {editingAddress && <div className="profile-form-actions"><button className="btn btn-primary" disabled={saving || locationsLoading || Boolean(locationsError)}><Check size={16} /> Save address</button></div>}
        </form>
      </section>

      <section className="profile-card">
        <div className="profile-card-heading"><div><span className="kicker">Your activity</span><h2>Account overview</h2></div></div>
        <div className="profile-stats">
          <article><Package /><strong>{stats.listings}</strong><span>Total listings</span></article>
          <article><Check /><strong>{stats.activeListings}</strong><span>Active listings</span></article>
          <article><CalendarDays /><strong>{stats.completedBookings}</strong><span>Completed service bookings</span></article>
          <article><CalendarDays /><strong>{profile.createdAt ? new Date(profile.createdAt).toLocaleDateString() : '—'}</strong><span>Account created</span></article>
        </div>
      </section>

      <section className="profile-card">
        <div className="profile-card-heading"><div><span className="kicker">Account controls</span><h2>Account preferences</h2></div></div>
        <div className="preferences-list">
          <div><div><h3>Notifications</h3><p>Notification preferences are not currently available in account settings.</p></div><span className="preference-unavailable">Not configured</span></div>
          <div><div><h3>Privacy</h3><p>Privacy controls are not currently exposed by the account API.</p></div><span className="preference-unavailable">Not configured</span></div>
          <div><div><h3>Change password</h3><p>Use the supported password recovery flow to set a new password.</p></div><Link className="btn btn-soft" to="/forgot-password">Reset password</Link></div>
          <div><div><h3>Account management</h3><p>Sign out securely from the navigation bar. Account deletion is not currently supported.</p></div></div>
        </div>
      </section>
    </div>
  );
}
