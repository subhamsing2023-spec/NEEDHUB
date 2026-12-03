import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  BriefcaseBusiness, CalendarCheck, CheckCircle2, ClipboardList, Clock3,
  MapPin, Search, ShieldCheck, UserRound, Users, Upload,
} from 'lucide-react';
import api from './api';
import useAuth from './context/useAuth';
import DashboardHeaderComponent from './components/dashboard/DashboardHeader';
import QuickActions from './components/dashboard/QuickActions';
import ServiceEditor from './components/dashboard/ServiceEditor';
import AdminUsers from './components/dashboard/AdminUsers';
import { CustomerDashboardLayout, ProviderDashboardLayout } from './components/dashboard/DashboardLayout';
import { AdminCatalogueSection, AdminLocationsSection, UnavailableFeatureSection } from './components/dashboard/DashboardFeaturePages';
import { ProviderDetails, ServicesPage } from './pages/MarketplacePages';
import { AuthPage, ForgotPasswordPage, ResetPasswordPage } from './pages/AuthPages';
import ProviderRegistrationPage from './pages/ProviderRegistrationPage';
import ProviderSearchPage from './pages/ProviderSearchPage';
import Home from './pages/Home';
import BrowsePage from './pages/BrowsePage';
import FeedbackPage from './pages/FeedbackPage';
import { AboutPage, CategoriesPage, ContactPage } from './pages/InfoPages';
import ProfilePage from './components/profile/ProfilePage';
import useOdishaLocations from './hooks/useOdishaLocations';
import { clearRecentSearches, getRecentSearches } from './utils/recentSearches';
import {
  CreateListingPage, EditListingPage, ListingDetailsPage, MyListingsPage,
} from './pages/ListingPages';

const emptyServiceForm = () => ({
  title: '',
  description: '',
  category: '',
  price: '',
  priceType: 'starting',
  location: '',
  availability: 'Schedule on request',
  imagesText: '',
});

function buildServicePayload(form, formElement) {
  const images = form.imagesText.split(/\n|,/).map((value) => value.trim()).filter(Boolean);
  const files = Array.from(formElement.elements.images.files || []);
  if (images.some((value) => {
    try {
      return !['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return true;
    }
  })) throw new Error('Enter valid image URLs, one per line');
  if (images.length + files.length > 5) throw new Error('Choose up to five service images in total');
  if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
    throw new Error('Choose JPEG, PNG, or WebP images no larger than 5 MB each');
  }
  const fields = {
    title: form.title,
    description: form.description,
    category: form.category,
    price: form.price,
    priceType: form.priceType,
    location: form.location,
    availability: form.availability,
  };
  const payload = { ...fields, price: Number(fields.price), images };
  if (!files.length) return payload;
  const multipart = new FormData();
  for (const [key, value] of Object.entries(fields)) multipart.append(key, String(value));
  multipart.append('imageUrls', JSON.stringify(images));
  files.forEach((file) => multipart.append('images', file));
  return multipart;
}

function ProtectedDashboard({ role }) {
  const { user, loading, logoutPending, sessionError } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedPage = searchParams.get('section') || 'Overview';
  const selectPage = (page) => page === 'Overview' ? setSearchParams({}) : setSearchParams({ section: page });
  if (loading) return <div className="loading page-shell">Loading dashboard...</div>;
  if (logoutPending) return <div className="loading page-shell">Signing out...</div>;
  if (sessionError) return <section className="dashboard-section dashboard-error" role="alert"><h2>Session could not be restored</h2><p>{sessionError}</p><button className="btn btn-soft" onClick={() => window.location.reload()}>Try again</button></section>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={`/dashboard/${user.role}`} replace />;
  const Layout = role === 'customer' ? CustomerDashboardLayout : ProviderDashboardLayout;
  return (
    <Layout selectedPage={selectedPage} onSelect={selectPage}>
      <DashboardContent role={role} selectedPage={selectedPage} onNavigate={selectPage} />
    </Layout>
  );
}

function ServicesRoute() {
  const { search } = useLocation();
  return <ServicesPage key={search} />;
}

function ProviderLocationFields({ profile }) {
  const { districts, cities, loading, error } = useOdishaLocations();
  const [district, setDistrict] = useState(profile?.district || '');
  const [city, setCity] = useState(profile?.city || '');

  return (
    <>
      <label>District<select name="district" required disabled={loading || Boolean(error)} value={district} onChange={(event) => { setDistrict(event.target.value); setCity(''); }}><option value="">Select Odisha district</option>{districts.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
      <label>City / town<select name="city" required disabled={loading || !district || Boolean(error)} value={city} onChange={(event) => setCity(event.target.value)}><option value="">Select city or town</option>{cities.filter((item) => item.district === district).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
      {error && <span className="form-error" role="alert">{error}</span>}
    </>
  );
}

function DashboardContent({ role, selectedPage, onNavigate }) {
      const { user, setUser } = useAuth();
      const [bookings, setBookings] = useState([]);
      const [quotations, setQuotations] = useState([]);
      const [savedListings, setSavedListings] = useState([]);
      const [recentSearchState, setRecentSearchState] = useState(() => {
        if (role !== 'customer') return { searches: [], error: '' };
        try {
          return { searches: getRecentSearches(user.id), error: '' };
        } catch {
          return { searches: [], error: 'Recent searches could not be loaded from this browser.' };
        }
      });
      const { searches: recentSearches, error: recentSearchError } = recentSearchState;
      const [services, setServices] = useState([]);
      const [reviews, setReviews] = useState([]);
      const [providerProfile, setProviderProfile] = useState(null);
      const [admin, setAdmin] = useState(null);
      const [users, setUsers] = useState([]);
      const [adminReviews, setAdminReviews] = useState([]);
      const [adminFeedback, setAdminFeedback] = useState([]);
      const [contactMessages, setContactMessages] = useState([]);
      const [categories, setCategories] = useState([]);
      const [serviceCategories, setServiceCategories] = useState([]);
      const [complaints, setComplaints] = useState([]);
      const [adminComplaints, setAdminComplaints] = useState([]);
      const [pending, setPending] = useState([]);
      const [verificationLinks, setVerificationLinks] = useState({});
      const [userSearch, setUserSearch] = useState('');
      const [loading, setLoading] = useState(true);
      const [dashboardError, setDashboardError] = useState('');
      const [serviceForm, setServiceForm] = useState(emptyServiceForm);
      const [editingService, setEditingService] = useState(null);
      const [quoteForm, setQuoteForm] = useState({ bookingId: '', amount: '', description: '', estimatedDuration: '', validUntil: '' });

      useEffect(() => {
        const load = async () => {
          try {
            if (role === 'admin') {
              const [dashboard, userResponse, pendingResponse, bookingResponse, reviewResponse, categoryResponse, complaintResponse, feedbackResponse, contactResponse] = await Promise.all([
                api.get('/admin/dashboard'), api.get('/admin/users'), api.get('/admin/providers/pending'), api.get('/admin/bookings'), api.get('/admin/reviews'),
                api.get('/categories/admin/all'), api.get('/complaints/admin/all'), api.get('/feedback/admin/pending'), api.get('/contact/admin'),
              ]);
              setAdmin(dashboard.data.data); setUsers(userResponse.data.data); setPending(pendingResponse.data.data); setBookings(bookingResponse.data.data); setAdminReviews(reviewResponse.data.data);
              setCategories(categoryResponse.data.data); setAdminComplaints(complaintResponse.data.data);
              setAdminFeedback(feedbackResponse.data.data); setContactMessages(contactResponse.data.data);
            } else {
              const [bookingResponse, quotationResponse] = await Promise.all([api.get('/bookings/my'), api.get('/quotations/my')]);
              setBookings(bookingResponse.data.data); setQuotations(quotationResponse.data.data);
              if (role === 'provider') {
                const [serviceResponse, profileResponse, categoryResponse] = await Promise.all([
                  api.get('/services/mine'), api.get('/providers/me/profile'), api.get('/categories'),
                ]);
                setServices(serviceResponse.data.data);
                setProviderProfile(profileResponse.data.data);
                setServiceCategories(categoryResponse.data.data);
                const reviewResponse = await api.get(`/reviews/provider/${profileResponse.data.data._id}`);
                setReviews(reviewResponse.data.data);
              } else {
                const [reviewResponse, complaintResponse, savedListingsResponse] = await Promise.all([
                  api.get('/reviews/my'), api.get('/complaints/my'), api.get('/users/saved-listings'),
                ]);
                setReviews(reviewResponse.data.data);
                setComplaints(complaintResponse.data.data);
                setSavedListings(savedListingsResponse.data.data);
              }
            }
          } catch (error) {
            const message = error.response?.data?.message || 'Unable to load dashboard data';
            setDashboardError(message);
            toast.error(message);
          } finally {
            setLoading(false);
          }
        };
        load();
      }, [role, user?.id]);

      const createService = async (event) => {
        event.preventDefault();
        try {
          const payload = buildServicePayload(serviceForm, event.currentTarget);
          const { data } = await api.post('/services', payload);
          setServices((items) => [data.data, ...items]); toast.success('Service created');
          setServiceForm(emptyServiceForm());
        } catch (error) { toast.error(error.response?.data?.message || error.message || 'Unable to create service'); }
      };
      const updateService = async (event) => {
        event.preventDefault();
        try {
          const payload = buildServicePayload(serviceForm, event.currentTarget);
          const { data } = await api.put(`/services/${editingService._id}`, payload);
          setServices((items) => items.map((item) => item._id === editingService._id ? data.data : item));
          setEditingService(null);
          setServiceForm(emptyServiceForm());
          toast.success('Service updated');
        } catch (error) { toast.error(error.response?.data?.message || error.message || 'Unable to update service'); }
      };
      const sendQuotation = async (event) => {
        event.preventDefault();
        try {
          const { data } = await api.post('/quotations', { ...quoteForm, amount: Number(quoteForm.amount), validUntil: new Date(quoteForm.validUntil).toISOString() });
          setQuotations((items) => [data.data, ...items]);
          setBookings((items) => items.map((item) => item._id === quoteForm.bookingId ? { ...item, status: 'Quoted' } : item));
          toast.success('Quotation sent');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to send quotation'); }
      };
      const updateBooking = async (bookingId, status) => {
        try {
          await api.patch(`/bookings/${bookingId}/status`, { status });
          setBookings((items) => items.map((item) => item._id === bookingId ? { ...item, status } : item));
          toast.success('Booking updated');
        }
        catch (error) { toast.error(error.response?.data?.message || 'Unable to update booking'); }
      };
      const respond = async (id, status) => {
        try {
          await api.patch(`/quotations/${id}/respond`, { status });
          const quotation = quotations.find((item) => item._id === id);
          setQuotations((items) => items.map((item) => item._id === id ? { ...item, status } : item));
          if (quotation?.bookingId?._id) {
            setBookings((items) => items.map((item) => item._id === quotation.bookingId._id ? { ...item, status: status === 'Accepted' ? 'Confirmed' : 'Rejected' } : item));
          }
          toast.success(`Quotation ${status.toLowerCase()}`);
        }
        catch (error) { toast.error(error.response?.data?.message || 'Unable to respond'); }
      };
      const verify = async (id, approved) => {
        try {
          await api.patch(`/admin/providers/${id}/${approved ? 'verify' : 'reject'}`);
          setPending((items) => items.filter((item) => item._id !== id));
          if (approved) setAdmin((current) => ({ ...current, pendingProviders: Math.max(0, current.pendingProviders - 1) }));
          toast.success(approved ? 'Provider verified' : 'Provider rejected');
        }
        catch (error) { toast.error(error.response?.data?.message || 'Action failed'); }
      };
      const loadVerificationDocuments = async (id) => {
        try {
          const { data } = await api.get(`/admin/providers/${id}/documents`);
          setVerificationLinks((current) => ({ ...current, [id]: data.data }));
          if (!data.data.length) toast.error('This provider has not submitted documents yet');
        } catch (error) {
          toast.error(error.response?.data?.message || 'Unable to load verification documents');
        }
      };
      const setUserActive = async (target, isActive) => {
        try {
          await api.patch(`/admin/users/${target._id}/status`, { isActive });
          setUsers((items) => items.map((item) => item._id === target._id ? { ...item, isActive } : item));
          toast.success(`Account ${isActive ? 'activated' : 'suspended'}`);
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to update account'); }
      };
      const cancelBooking = async (id) => {
        try {
          await api.patch(`/bookings/${id}/cancel`);
          setBookings((items) => items.map((item) => item._id === id ? { ...item, status: 'Cancelled' } : item));
          toast.success('Booking cancelled');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to cancel booking'); }
      };
      const removeSavedListing = async (listingId) => {
        try {
          await api.delete(`/users/saved-listings/${listingId}`);
          setSavedListings((items) => items.filter((item) => item._id !== listingId));
          setUser((current) => ({ ...current, savedListings: (current.savedListings || []).filter((id) => id !== listingId) }));
          toast.success('Removed from saved listings');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to remove saved listing'); }
      };
      const clearSearchHistory = () => {
        try {
          clearRecentSearches(user.id);
          setRecentSearchState({ searches: [], error: '' });
        } catch {
          setRecentSearchState((current) => ({ ...current, error: 'Recent searches could not be cleared from this browser.' }));
          toast.error('Unable to clear recent searches');
        }
      };
      const submitReview = async (event, bookingId) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        try {
          const { data } = await api.post('/reviews', {
            bookingId,
            rating: Number(formData.get('rating')),
            comment: formData.get('comment'),
          });
          setReviews((items) => [data.data, ...items]);
          toast.success('Review submitted');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to submit review'); }
      };
      const saveProviderProfile = async (event, verification = false) => {
        event.preventDefault();
        const formElement = event.currentTarget.tagName === 'FORM' ? event.currentTarget : event.currentTarget.form;
        const formData = new FormData(formElement);
        const customServiceName = String(formData.get('customServiceName') || '').trim();
        const payload = {
          bio: formData.get('bio'),
          experience: Number(formData.get('experience') || 0),
          city: formData.get('city'),
          district: formData.get('district'),
          serviceAreas: String(formData.get('serviceAreas') || '').split(',').map((item) => item.trim()).filter(Boolean),
          categories: String(formData.get('categories') || '').split(',').map((item) => item.trim()).filter(Boolean),
          subcategory: formData.get('subcategory') || '',
          skills: String(formData.get('skills') || '').split(',').map((item) => item.trim()).filter(Boolean),
          workDescription: formData.get('workDescription') || formData.get('bio'),
          serviceRadius: Number(formData.get('serviceRadius') || 10),
          availability: formData.get('availability'),
          pricing: {
            visitingCharges: Number(formData.get('visitingCharges') || 0),
            hourlyCharges: Number(formData.get('hourlyCharges') || 0),
            dailyCharges: Number(formData.get('dailyCharges') || 0),
            emergencyCharges: Number(formData.get('emergencyCharges') || 0),
            customServiceCharges: customServiceName
              ? [{ name: customServiceName, amount: Number(formData.get('customServiceAmount') || 0) }]
              : providerProfile?.pricing?.customServiceCharges || [],
          },
        };
        try {
          const { data } = await api.post(verification ? '/providers/verification' : '/providers/profile', payload);
          setProviderProfile(data.data);
          toast.success(verification ? 'Verification submitted for review' : 'Provider profile saved');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to save provider profile'); }
      };
      const removeService = async (serviceId) => {
        try {
          await api.delete(`/services/${serviceId}`);
          setServices((items) => items.map((item) => item._id === serviceId ? { ...item, isActive: false } : item));
          toast.success('Service removed');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to remove service'); }
      };
      const setServiceActive = async (service) => {
        try {
          const { data } = await api.put(`/services/${service._id}`, { isActive: !service.isActive });
          setServices((items) => items.map((item) => item._id === service._id ? data.data : item));
          toast.success(service.isActive ? 'Service paused' : 'Service published');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to update service availability'); }
      };
      const uploadVerificationDocuments = async (event) => {
        event.preventDefault();
        const files = event.currentTarget.elements.documents.files;
        if (!files.length) return toast.error('Choose at least one document');
        const formData = new FormData();
        formData.append('verificationType', event.currentTarget.elements.verificationType.value);
        Array.from(files).forEach((file) => formData.append('documents', file));
        try {
          const { data } = await api.post('/providers/verification/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
          setProviderProfile(data.data);
          toast.success('Documents uploaded');
        } catch (error) { toast.error(error.response?.data?.message || 'Document upload unavailable'); }
      };
      const saveAvailability = async (event) => {
        event.preventDefault();
        const availability = new FormData(event.currentTarget).get('availability');
        try {
          const { data } = await api.put('/providers/profile', { availability });
          setProviderProfile(data.data);
          toast.success('Availability updated');
        } catch (error) {
          toast.error(error.response?.data?.message || 'Unable to update availability');
        }
      };
      const submitComplaint = async (event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        try {
          const { data } = await api.post('/complaints', {
            subject: formData.get('subject'),
            description: formData.get('description'),
            bookingId: formData.get('bookingId') || undefined,
          });
          setComplaints((items) => [data.data, ...items]);
          event.currentTarget.reset();
          toast.success('Complaint submitted');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to submit complaint'); }
      };
      const createCategory = async (event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        try {
          const { data } = await api.post('/categories', { name: formData.get('name'), description: formData.get('description') });
          setCategories((items) => [...items, data.data].sort((a, b) => a.name.localeCompare(b.name)));
          event.currentTarget.reset();
          toast.success('Category created');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to create category'); }
      };
      const removeCategory = async (id) => {
        try {
          await api.delete(`/categories/${id}`);
          setCategories((items) => items.filter((item) => item._id !== id));
          toast.success('Category removed');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to remove category'); }
      };
      const updateComplaint = async (id, status) => {
        try {
          await api.patch(`/complaints/admin/${id}`, { status });
          setAdminComplaints((items) => items.map((item) => item._id === id ? { ...item, status } : item));
          toast.success('Complaint updated');
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to update complaint'); }
      };
      const updateFeedbackStatus = async (id, status) => {
        try {
          await api.patch(`/feedback/admin/${id}/status`, { status });
          setAdminFeedback((items) => items.filter((item) => item._id !== id));
          toast.success(`Feedback ${status.toLowerCase()}`);
        } catch (error) { toast.error(error.response?.data?.message || 'Unable to update feedback'); }
      };
      if (loading) return <div className="loading">Loading data...</div>;
      if (dashboardError) return (
        <section className="dashboard-section dashboard-error" role="alert">
          <h2>Dashboard data is unavailable</h2>
          <p>{dashboardError}</p>
          <button className="btn btn-soft" onClick={() => window.location.reload()}>Try again</button>
        </section>
      );

      if (selectedPage === 'Notifications') return <UnavailableFeatureSection title="Notifications" message="Notifications are not available yet. No notification data is being generated." />;
      if (role === 'provider' && selectedPage === 'Earnings') return <UnavailableFeatureSection title="Earnings" message="NEEDHUB does not process payments yet, so there is no earnings data to display." />;
      if (role === 'customer' && selectedPage === 'Payments') return <UnavailableFeatureSection title="Payments" message="NEEDHUB does not process payments yet. No payment methods or transaction data are stored." />;
      if (role === 'admin' && selectedPage === 'Payments') return <UnavailableFeatureSection title="Payments" message="Payments are not enabled on NEEDHUB, and no payment data is being processed." />;
      if (role === 'admin' && selectedPage === 'Listings') return <AdminCatalogueSection kind="products" />;
      if (role === 'admin' && selectedPage === 'Services') return <AdminCatalogueSection kind="services" />;
      if (role === 'admin' && selectedPage === 'Locations') return <AdminLocationsSection />;
      if (['Profile', 'Profile Settings'].includes(selectedPage)) return <ProfilePage />;
      if (role === 'provider' && selectedPage === 'Availability') return (
        <>
          <DashboardHeader title="Availability" subtitle="Set whether customers can request your services" />
          <section className="dashboard-section">
            <form className="profile-editor availability-form" onSubmit={saveAvailability}>
              <label>Service availability<select name="availability" defaultValue={providerProfile?.availability || 'Unconfirmed'}><option value="Available">Available</option><option value="Unavailable">Unavailable</option><option value="Unconfirmed">Unconfirmed</option></select></label>
              <button className="btn btn-primary">Save availability</button>
            </form>
          </section>
        </>
      );
      if (role === 'provider' && selectedPage === 'Verification Status') return (
        <>
          <DashboardHeader title="Verification status" subtitle="Submit documents for private NEEDHUB admin review" />
          <section className="dashboard-section">
            <div className="verification-status">Overall status: <strong>{providerProfile?.verificationStatus || 'Pending'}</strong></div>
            <div className="verification-check-grid">
              {Object.entries(providerProfile?.verificationChecks || {}).map(([key, status]) => <div key={key}><strong>{key[0].toUpperCase() + key.slice(1)}</strong><span>{status}</span></div>)}
            </div>
            <p className="provider-form-note">Do not upload Aadhaar, PAN, or financial documents. Use a driving licence, passport, or voter ID for identity; a utility bill or rental agreement for address; and a work reference or certificate for experience.</p>
            <form className="profile-upload verification-upload" onSubmit={uploadVerificationDocuments}>
              <label>Verification type<select name="verificationType" required><option value="identity">Identity verification</option><option value="address">Address verification</option><option value="experience">Experience verification</option></select></label>
              <label>Document files<input name="documents" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple required /></label>
              <button className="btn btn-soft"><Upload /> Upload privately</button>
            </form>
            {providerProfile?.verificationStatus === 'Rejected' && <p className="form-error">Your verification was rejected. Contact NEEDHUB support before resubmitting.</p>}
          </section>
        </>
      );
      if (selectedPage === 'Settings') return (
        <>
          <DashboardHeader title="Account settings" subtitle="Review account access and available preferences" />
          <section className="dashboard-section settings-overview">
            <h2>Account access</h2>
            <p><strong>Email:</strong> {user.email}</p>
            <p><strong>Account type:</strong> {user.role}</p>
            <p>Password changes and notification preferences are not currently exposed by the API.</p>
            <Link className="btn btn-soft" to="/forgot-password">Reset password</Link>
          </section>
        </>
      );

      if (role === 'customer' && selectedPage === 'Complaints') return (
        <>
          <DashboardHeader title="Support complaints" subtitle="Report an issue and follow its resolution" />
          <section className="dashboard-section">
            <form className="profile-editor" onSubmit={submitComplaint}>
              <label>Subject<input name="subject" required maxLength={120} placeholder="Brief issue summary" /></label>
              <label>Related booking<select name="bookingId"><option value="">General complaint</option>{bookings.map((item) => <option value={item._id} key={item._id}>{item.serviceId?.title || 'Booking'} · {item.status}</option>)}</select></label>
              <label>Details<textarea name="description" required maxLength={2000} placeholder="Describe what happened" /></label>
              <button className="btn btn-primary">Submit complaint</button>
            </form>
          </section>
          <section className="dashboard-section">
            <div className="section-title"><h2>Your complaints</h2><span>{complaints.length} total</span></div>
            {complaints.length ? complaints.map((item) => <div className="list-row" key={item._id}><div><strong>{item.subject}</strong><small>{item.description}</small></div><span className={`status ${item.status === 'Resolved' ? 'confirmed' : ''}`}>{item.status}</span></div>) : <div className="empty-inline">No complaints submitted.</div>}
          </section>
        </>
      );

      if (role === 'customer' && selectedPage === 'Saved Listings') return (
        <>
          <DashboardHeader title="Saved listings" subtitle="Products you saved while browsing the Odisha marketplace" />
          {savedListings.length ? <div className="my-listings-grid">{savedListings.map((item) => (
            <article className="my-listing-card" key={item._id}>
              <div className="my-listing-info"><span className="status confirmed">Saved</span><span className="listing-category">{item.category} · {item.transactionType}</span><h2><Link to={`/listings/${item._id}`}>{item.title}</Link></h2><p><MapPin size={15} /> {item.location.city}, {item.location.district}, Odisha</p><strong>₹{Number(item.price).toLocaleString('en-IN')}</strong></div>
              <div className="my-listing-actions"><Link className="btn btn-soft" to={`/listings/${item._id}`}>View listing</Link><button className="btn btn-danger-soft" onClick={() => removeSavedListing(item._id)}>Remove</button></div>
            </article>
          ))}</div> : <section className="dashboard-section empty-inline">No saved listings yet. Browse local products and save items to find them here.</section>}
          <section className="dashboard-section"><Link className="btn btn-primary" to="/browse?kind=product">Browse local products</Link></section>
        </>
      );

      if (role === 'provider' && selectedPage === 'Profile Management') return (
        <>
          <DashboardHeader title="My professional profile" subtitle="Manage your services, service area, and pricing information" />
          <section className="dashboard-section">
            <div className="verification-status">Verification status: <strong>{providerProfile?.verificationStatus || 'Pending'}</strong></div>
            <form className="profile-editor" onSubmit={(event) => saveProviderProfile(event)}>
              <label>About your service<textarea name="bio" required minLength={10} defaultValue={providerProfile?.bio || ''} /></label>
              <label>Work description<textarea name="workDescription" required minLength={20} maxLength={3000} defaultValue={providerProfile?.workDescription || providerProfile?.bio || ''} /></label>
              <label>Years of experience<input name="experience" type="number" min="0" required defaultValue={providerProfile?.experience || 0} /></label>
              <ProviderLocationFields profile={providerProfile} />
              <label>Service areas (comma separated)<input name="serviceAreas" defaultValue={providerProfile?.serviceAreas?.join(', ') || ''} /></label>
              <label>Categories (comma separated)<input name="categories" required defaultValue={providerProfile?.categories?.join(', ') || ''} placeholder="Home Services, Education, Vehicle Services" /></label>
              <label>Subcategory<input name="subcategory" defaultValue={providerProfile?.subcategory || ''} /></label>
              <label>Skills (comma separated)<input name="skills" defaultValue={providerProfile?.skills?.join(', ') || ''} /></label>
              <label>Service radius in km<input name="serviceRadius" type="number" min="1" max="250" defaultValue={providerProfile?.serviceRadius || 10} /></label>
              <label>Visiting charges<input name="visitingCharges" type="number" min="0" step="0.01" defaultValue={providerProfile?.pricing?.visitingCharges || 0} /></label>
              <label>Hourly charges<input name="hourlyCharges" type="number" min="0" step="0.01" defaultValue={providerProfile?.pricing?.hourlyCharges || 0} /></label>
              <label>Daily charges<input name="dailyCharges" type="number" min="0" step="0.01" defaultValue={providerProfile?.pricing?.dailyCharges || 0} /></label>
              <label>Emergency charges<input name="emergencyCharges" type="number" min="0" step="0.01" defaultValue={providerProfile?.pricing?.emergencyCharges || 0} /></label>
              <label>Custom service name<input name="customServiceName" maxLength={100} defaultValue={providerProfile?.pricing?.customServiceCharges?.[0]?.name || ''} /></label>
              <label>Custom service charge<input name="customServiceAmount" type="number" min="0" step="0.01" defaultValue={providerProfile?.pricing?.customServiceCharges?.[0]?.amount || 0} /></label>
              <label>Profile availability<select name="availability" defaultValue={providerProfile?.availability || 'Unconfirmed'}><option value="Available">Available</option><option value="Unavailable">Unavailable</option><option value="Unconfirmed">Availability not confirmed</option></select></label>
              <div className="profile-actions"><button className="btn btn-soft" type="submit">Save profile</button><button className="btn btn-primary" type="button" onClick={(event) => saveProviderProfile(event, true)}>Submit for verification</button></div>
            </form>
            <p className="provider-form-note">Update personal contact details and profile photo from My Profile. Manage private documents under Verification Status.</p>
          </section>
        </>
      );

      if (role === 'provider' && selectedPage === 'My Services') return (
        <>
          <DashboardHeader title="My services" subtitle="Services customers can discover and request" />
          <section className="dashboard-section">
            {providerProfile?.verificationStatus === 'Verified'
              ? <ServiceEditor
                form={serviceForm}
                setForm={setServiceForm}
                categories={serviceCategories}
                onSubmit={editingService ? updateService : createService}
                editing={Boolean(editingService)}
                onCancel={() => {
                  setEditingService(null);
                  setServiceForm(emptyServiceForm());
                }}
              />
              : <p className="muted">Complete your provider profile and get verified before listing services.</p>}
            {services.length ? services.map((service) => (
              <div className="list-row" key={service._id}>
                <div><strong>{service.title}</strong><small>{service.category} · ₹{service.price} / {service.priceType} · {service.isActive ? 'Published' : 'Paused'} · {service.availability}</small></div>
                <div className="service-actions">
                  <button className="btn btn-soft" onClick={() => {
                    setEditingService(service);
                    setServiceForm({
                      title: service.title,
                      description: service.description,
                      category: service.category,
                      price: String(service.price),
                      priceType: service.priceType,
                      location: service.location || '',
                      availability: service.availability || 'Schedule on request',
                      imagesText: (service.images || []).join('\n'),
                    });
                  }}>Edit</button>
                  <button className="btn btn-soft" onClick={() => setServiceActive(service)}>{service.isActive ? 'Pause' : 'Publish'}</button>
                  {service.isActive && <button className="btn btn-soft" onClick={() => removeService(service._id)}>Remove</button>}
                </div>
              </div>
            )) : <div className="empty-inline">You have not listed any services yet.</div>}
          </section>
        </>
      );

      if ((role === 'provider' && selectedPage === 'Quotations') || (role === 'customer' && selectedPage === 'Pending Quotations')) return (
        <>
          <DashboardHeader title={selectedPage} subtitle="Review quotations associated with your bookings" />
          <section className="dashboard-section">
            {(role === 'customer' ? quotations.filter((quote) => quote.status === 'Pending') : quotations).length ? (role === 'customer' ? quotations.filter((quote) => quote.status === 'Pending') : quotations).map((quote) => <article className="quotation-row" key={quote._id}><div><span className={`status ${quote.status.toLowerCase()}`}>{quote.status}</span><h3>₹{quote.amount} · {quote.estimatedDuration}</h3><p>{quote.description}</p><small>Valid until {new Date(quote.validUntil).toLocaleDateString()}</small></div>{role === 'customer' && quote.status === 'Pending' && <div className="quote-actions"><button className="btn btn-soft" onClick={() => respond(quote._id, 'Rejected')}>Reject</button><button className="btn btn-primary" onClick={() => respond(quote._id, 'Accepted')}>Accept</button></div>}</article>) : <div className="empty-inline">No quotations yet.</div>}
          </section>
        </>
      );

      if (role === 'customer' && selectedPage === 'My Reviews') return (
        <>
          <DashboardHeader title="My reviews" subtitle="Share feedback about completed services" />
          <section className="dashboard-section">
            {bookings.filter((item) => item.status === 'Completed' && !reviews.some((review) => review.bookingId?._id === item._id)).map((item) => <form className="review-form" key={item._id} onSubmit={(event) => submitReview(event, item._id)}><strong>{item.serviceId?.title || 'Completed service'}</strong><select name="rating" defaultValue="5"><option value="5">5 stars</option><option value="4">4 stars</option><option value="3">3 stars</option><option value="2">2 stars</option><option value="1">1 star</option></select><input name="comment" required minLength="3" placeholder="Write your review" /><button className="btn btn-primary">Submit review</button></form>)}
            {reviews.length ? reviews.map((review) => <div className="list-row" key={review._id}><div><strong>{review.providerId?.userId?.name || 'Provider'} · {'★'.repeat(review.rating)}</strong><small>{review.comment}</small></div></div>) : <div className="empty-inline">No reviews submitted yet.</div>}
          </section>
        </>
      );

      if (role === 'provider' && selectedPage === 'Reviews') return (
        <>
          <DashboardHeader title="Customer reviews" subtitle="Feedback from customers who booked your services" />
          <section className="dashboard-section">
            {reviews.length ? reviews.map((review) => <div className="list-row" key={review._id}><div><strong>{review.customerId?.name || 'Customer'} · {'★'.repeat(review.rating)}</strong><small>{review.comment}</small></div></div>) : <div className="empty-inline">No customer reviews yet.</div>}
          </section>
        </>
      );

      if (role === 'admin') return (
        <>
          <DashboardHeader title={selectedPage === 'Overview' ? 'Admin overview' : selectedPage} subtitle="Platform performance and management" />
          {selectedPage === 'Users' && <section className="dashboard-section"><div className="section-title"><h2>Manage users</h2><span>{users.length} accounts</span></div><input className="dashboard-search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search by name or email" /><AdminUsers users={users.filter((item) => `${item.name} ${item.email}`.toLowerCase().includes(userSearch.toLowerCase()))} onToggle={setUserActive} /></section>}
          {selectedPage === 'Provider Verifications' && <section className="dashboard-section"><div className="section-title"><h2>Verification requests</h2><span>{pending.length} pending</span></div>{pending.length ? pending.map((item) => <div className="list-row" key={item._id}><div><strong>{item.userId?.name}</strong><small>{item.city || 'No city'} · {item.categories?.join(', ') || 'No categories'}</small><small>Identity: {item.verificationChecks?.identity || 'Not submitted'} · Address: {item.verificationChecks?.address || 'Not submitted'} · Experience: {item.verificationChecks?.experience || 'Not submitted'}</small><button className="text-button" onClick={() => loadVerificationDocuments(item._id)}>Load private verification documents</button>{verificationLinks[item._id]?.map((document, index) => <a key={`${document.verificationType}-${index}`} href={document.url} target="_blank" rel="noreferrer">Open {document.verificationType} document {index + 1}</a>)}</div><div className="admin-actions"><button className="btn btn-soft" onClick={() => verify(item._id, false)}>Reject</button><button className="btn btn-primary" onClick={() => verify(item._id, true)}>Verify</button></div></div>) : <div className="empty-inline">No providers are waiting for review.</div>}</section>}
          {selectedPage === 'Bookings' && <section className="dashboard-section"><div className="section-title"><h2>All bookings</h2><span>{bookings.length} total</span></div>{bookings.length ? <div className="booking-list">{bookings.map((item) => <article key={item._id}><div><span className={`status ${item.status.toLowerCase().replace(' ', '-')}`}>{item.status}</span><h3>{item.serviceId?.title || 'Service booking'}</h3><p>{item.customerId?.name} · {item.description}</p><small>{item.providerId?.userId?.name || 'Provider'} · {item.location} · {new Date(item.preferredDate).toLocaleDateString()}</small></div></article>)}</div> : <div className="empty-inline">No bookings yet.</div>}</section>}
          {selectedPage === 'Reviews' && <section className="dashboard-section"><div className="section-title"><h2>Customer reviews</h2><span>{adminReviews.length} reviews</span></div>{adminReviews.length ? adminReviews.map((review) => <div className="list-row" key={review._id}><div><strong>{review.customerId?.name || 'Customer'} · {'★'.repeat(review.rating)}</strong><small>{review.comment}</small></div><small>{review.providerId?.userId?.name || 'Provider'}</small></div>) : <div className="empty-inline">No reviews yet.</div>}</section>}
          {selectedPage === 'Categories' && (
            <>
              <section className="dashboard-section">
                <div className="section-title"><h2>Service categories</h2><span>{categories.length} active</span></div>
                <form className="inline-form" onSubmit={createCategory}>
                  <input name="name" required placeholder="Category name" />
                  <input name="description" placeholder="Description" />
                  <button className="btn btn-primary">Add category</button>
                </form>
              </section>
              <section className="dashboard-section">
                {categories.length ? categories.map((item) => <div className="list-row" key={item._id}><div><strong>{item.name}</strong><small>{item.description || 'No description'}</small></div><button className="btn btn-soft" onClick={() => removeCategory(item._id)}>Remove</button></div>) : <div className="empty-inline">No active categories.</div>}
              </section>
            </>
          )}
          {selectedPage === 'Complaints' && (
            <section className="dashboard-section">
              <div className="section-title"><h2>Customer complaints</h2><span>{adminComplaints.length} total</span></div>
              {adminComplaints.length ? adminComplaints.map((item) => <article className="complaint-row" key={item._id}><div><strong>{item.subject}</strong><small>{item.customerId?.name || 'Customer'} · {item.description}</small></div><div className="admin-actions"><select value={item.status} onChange={(event) => updateComplaint(item._id, event.target.value)}><option>Open</option><option>In Review</option><option>Resolved</option><option>Rejected</option></select></div></article>) : <div className="empty-inline">No complaints.</div>}
            </section>
          )}
          {selectedPage === 'Feedback Moderation' && <section className="dashboard-section"><div className="section-title"><h2>Feedback awaiting review</h2><span>{adminFeedback.length} pending</span></div>{adminFeedback.length ? adminFeedback.map((item) => <article className="complaint-row" key={item._id}><div><strong>{item.userId?.name || 'Member'} · {'★'.repeat(item.rating)}</strong><small>{item.category} · {item.message}</small></div><div className="admin-actions"><button className="btn btn-soft" onClick={() => updateFeedbackStatus(item._id, 'Rejected')}>Reject</button><button className="btn btn-primary" onClick={() => updateFeedbackStatus(item._id, 'Published')}>Publish</button></div></article>) : <div className="empty-inline">No feedback is awaiting review.</div>}</section>}
          {selectedPage === 'Contact Messages' && <section className="dashboard-section"><div className="section-title"><h2>Contact enquiries</h2><span>{contactMessages.length} recent</span></div>{contactMessages.length ? contactMessages.map((item) => <article className="complaint-row" key={item._id}><div><strong>{item.subject}</strong><small>{item.name} · {item.email} · {item.message}</small></div><span>{new Date(item.createdAt).toLocaleDateString()}</span></article>) : <div className="empty-inline">No contact messages have been received.</div>}</section>}
          {selectedPage !== 'Overview' && <div className="dashboard-section"><button className="btn btn-soft" onClick={() => onNavigate('Overview')}>Back to overview</button></div>}
          {selectedPage !== 'Overview' ? null : <>
          {selectedPage === 'Overview' && <QuickActions role={role} onNavigate={onNavigate} />}
          <div className="stat-grid">
            {[['Total users', admin?.users, Users], ['Customers', admin?.customers, UserRound], ['Providers', admin?.providers, BriefcaseBusiness], ['Bookings', admin?.bookings, CalendarCheck], ['Pending verifications', admin?.pendingProviders, ShieldCheck], ['Completed', admin?.completedBookings, CheckCircle2]].map(([label, value, Icon]) => <article className="stat-card" key={label}><span><Icon /></span><div><small>{label}</small><strong>{value || 0}</strong></div></article>)}
          </div>
          <section className="dashboard-section"><div className="section-title"><h2>Provider verifications</h2><span>{pending.length} pending</span></div>{pending.length ? pending.map((item) => <div className="list-row" key={item._id}><div><strong>{item.userId?.name}</strong><small>{item.city || 'No city'} • {item.categories?.join(', ') || 'No categories'}</small><button className="text-button" onClick={() => loadVerificationDocuments(item._id)}>Load private verification documents</button></div><div><button className="btn btn-soft" onClick={() => verify(item._id, false)}>Reject</button><button className="btn btn-primary" onClick={() => verify(item._id, true)}>Verify</button></div></div>) : <div className="empty-inline">No pending verifications</div>}</section>
          <section className="dashboard-section"><div className="section-title"><h2>Recently added users</h2><button className="text-button" onClick={() => onNavigate('Users')}>Manage users</button></div><AdminUsers users={users.slice(0, 5)} onToggle={setUserActive} /></section>
          </>}
        </>
      );

      const pendingBookings = bookings.filter((item) => item.status === 'Pending' || item.status === 'Quoted');
      const visibleBookings = selectedPage === 'Booking History'
        ? bookings.filter((item) => ['Completed', 'Cancelled', 'Rejected'].includes(item.status))
        : selectedPage === 'My Bookings'
          ? bookings.filter((item) => !['Completed', 'Cancelled', 'Rejected'].includes(item.status))
          : selectedPage === 'Service Requests'
            ? bookings.filter((item) => ['Pending', 'Quoted'].includes(item.status))
            : selectedPage === 'Active Bookings'
              ? bookings.filter((item) => ['Confirmed', 'In Progress'].includes(item.status))
              : selectedPage === 'Completed Jobs'
                ? bookings.filter((item) => item.status === 'Completed')
                : bookings;
      return (
        <>
          <DashboardHeader title={selectedPage === 'Overview' ? `Welcome back, ${user.name}` : selectedPage} subtitle={role === 'provider' ? 'Manage your services and customer requests' : 'Here is what is happening with your bookings'} />
          {selectedPage === 'Overview' && <QuickActions role={role} onNavigate={onNavigate} />}
          <div className="stat-grid">
            {(role === 'provider'
              ? [['Total services', services.length, BriefcaseBusiness], ['Active services', services.filter((item) => item.isActive).length, CheckCircle2], ['Pending requests', pendingBookings.length, Clock3], ['Completed jobs', bookings.filter((item) => item.status === 'Completed').length, ClipboardList]]
              : [['Total bookings', bookings.length, CalendarCheck], ['Pending', pendingBookings.length, Clock3], ['Confirmed', bookings.filter((item) => item.status === 'Confirmed').length, CheckCircle2], ['Completed', bookings.filter((item) => item.status === 'Completed').length, ClipboardList]]
            ).map(([label, value, Icon]) => <article className="stat-card" key={label}><span><Icon /></span><div><small>{label}</small><strong>{value}</strong></div></article>)}
          </div>
          {selectedPage === 'Overview' && (
            <section className="dashboard-section">
              <div className="section-title"><h2>Recent activity</h2><span>From your latest service requests</span></div>
              {bookings.length
                ? [...bookings].sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)).slice(0, 4).map((booking) => (
                  <div className="list-row" key={booking._id}>
                    <div><strong>{booking.serviceId?.title || 'Service request'}</strong><small>{booking.description} · {new Date(booking.updatedAt || booking.createdAt).toLocaleDateString()}</small></div>
                    <span className={`status ${booking.status.toLowerCase().replace(' ', '-')}`}>{booking.status}</span>
                  </div>
                ))
                : <div className="empty-inline">No activity yet. Browse services to get started.</div>}
            </section>
          )}
          {role === 'customer' && selectedPage === 'Overview' && (
            <>
              <section className="dashboard-section">
                <div className="section-title"><h2>Recent searches</h2><button className="text-button" type="button" onClick={clearSearchHistory}>Clear history</button></div>
                {recentSearchError ? <p className="form-error" role="alert">{recentSearchError}</p> : recentSearches.length
                  ? <div className="recent-search-list">{recentSearches.map((item) => <Link key={`${item.url}-${item.createdAt}`} to={item.url}><Search size={16} /><span>{item.label}</span><small>{new Date(item.createdAt).toLocaleDateString()}</small></Link>)}</div>
                  : <div className="empty-inline">Your searches will appear here when you browse while signed in.</div>}
              </section>
              <section className="dashboard-section dashboard-feature-notice">
                <div className="section-title"><h2>Marketplace features</h2></div>
                <p>Bookings, saved listings, reviews, and address management are available. Product orders, payment history, and notifications are not yet supported; no payments are being processed.</p>
              </section>
            </>
          )}
          {role === 'provider' && selectedPage === 'Overview' && (
            <section className="dashboard-section">
              <div className="section-title"><h2>Listing performance</h2><span>Based on requests received</span></div>
              {services.length
                ? services.slice(0, 4).map((service) => (
                  <div className="list-row" key={service._id}>
                    <div><strong>{service.title}</strong><small>{service.category} · ₹{service.price} / {service.priceType}</small></div>
                    <span>{bookings.filter((booking) => booking.serviceId?._id === service._id || booking.serviceId === service._id).length} requests</span>
                  </div>
                ))
                : <div className="empty-inline">No listed services to report on yet.</div>}
            </section>
          )}
          {role === 'provider' && selectedPage === 'Overview' && <section className="dashboard-section"><div className="section-title"><h2>Create a service</h2></div>{providerProfile?.verificationStatus === 'Verified' ? <ServiceEditor form={serviceForm} setForm={setServiceForm} categories={serviceCategories} onSubmit={createService} /> : <p className="muted">Complete your provider profile and get verified before listing services.</p>}</section>}
          {role === 'provider' && ['Overview', 'Service Requests'].includes(selectedPage) && pendingBookings.length > 0 && <section className="dashboard-section"><div className="section-title"><h2>Send a quotation</h2></div><form className="inline-form" onSubmit={sendQuotation}><select required value={quoteForm.bookingId} onChange={(e) => setQuoteForm({ ...quoteForm, bookingId: e.target.value })}><option value="">Select request</option>{pendingBookings.map((item) => <option value={item._id} key={item._id}>{item.description}</option>)}</select><input required type="number" min="1" placeholder="Amount" value={quoteForm.amount} onChange={(e) => setQuoteForm({ ...quoteForm, amount: e.target.value })} /><input required placeholder="Duration" value={quoteForm.estimatedDuration} onChange={(e) => setQuoteForm({ ...quoteForm, estimatedDuration: e.target.value })} /><input required type="date" value={quoteForm.validUntil} onChange={(e) => setQuoteForm({ ...quoteForm, validUntil: e.target.value })} /><input required placeholder="Quotation description" value={quoteForm.description} onChange={(e) => setQuoteForm({ ...quoteForm, description: e.target.value })} /><button className="btn btn-primary">Send quotation</button></form></section>}
          <section className="dashboard-section"><div className="section-title"><h2>{role === 'provider' ? 'Service requests and bookings' : 'Your bookings'}</h2><Link to="/services">Explore services</Link></div>{visibleBookings.length ? <div className="booking-list">{visibleBookings.map((item) => <article key={item._id}><div><span className={`status ${item.status.toLowerCase().replace(' ', '-')}`}>{item.status}</span><h3>{item.serviceId?.title || 'Service booking'}</h3><p>{item.description}</p><small><MapPin /> {item.location} • {new Date(item.preferredDate).toLocaleDateString()}</small></div>{role === 'provider' && item.status === 'Pending' && <button className="btn btn-soft" onClick={() => updateBooking(item._id, 'Rejected')}>Reject request</button>}{role === 'provider' && item.status === 'Confirmed' && <button className="btn btn-soft" onClick={() => updateBooking(item._id, 'In Progress')}>Start service</button>}{role === 'provider' && item.status === 'In Progress' && <button className="btn btn-primary" onClick={() => updateBooking(item._id, 'Completed')}>Mark completed</button>}{role === 'customer' && ['Pending', 'Quoted', 'Confirmed'].includes(item.status) && <button className="btn btn-soft" onClick={() => cancelBooking(item._id)}>Cancel booking</button>}{role === 'customer' && quotations.find((quote) => quote.bookingId?._id === item._id)?.status === 'Pending' && <div className="quote-actions"><button className="btn btn-soft" onClick={() => respond(quotations.find((quote) => quote.bookingId?._id === item._id)._id, 'Rejected')}>Reject</button><button className="btn btn-primary" onClick={() => respond(quotations.find((quote) => quote.bookingId?._id === item._id)._id, 'Accepted')}>Accept</button></div>}</article>)}</div> : <div className="empty-inline">No bookings yet</div>}</section>
        </>
      );
    }

    function DashboardHeader({ title, subtitle }) {
      const { user } = useAuth();
      return <DashboardHeaderComponent title={title} subtitle={subtitle} user={user} />;
    }

    function RequireAuth({ children }) {
      const { user, loading } = useAuth();
      if (loading) return <div className="loading page-shell">Checking your session…</div>;
      return user ? children : <Navigate to="/login" replace />;
    }

    function App() {
      return (
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/feedback" element={<FeedbackPage />} />
          <Route path="/my-listings" element={<RequireAuth><MyListingsPage /></RequireAuth>} />
          <Route path="/listings/new" element={<RequireAuth><CreateListingPage /></RequireAuth>} />
          <Route path="/listings/:id/edit" element={<RequireAuth><EditListingPage /></RequireAuth>} />
          <Route path="/listings/:id" element={<ListingDetailsPage />} />
          <Route path="/services" element={<ServicesRoute />} />
          <Route path="/provider/:id" element={<ProviderDetails />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/customer/login" element={<AuthPage mode="login" expectedRole="customer" />} />
          <Route path="/provider/login" element={<AuthPage mode="login" expectedRole="provider" allowSocial={false} />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/provider/register" element={<ProviderRegistrationPage />} />
          <Route path="/providers/search" element={<ProviderSearchPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/dashboard/customer" element={<ProtectedDashboard role="customer" />} />
          <Route path="/dashboard/provider" element={<ProtectedDashboard role="provider" />} />
          <Route path="/dashboard/admin" element={<ProtectedDashboard role="admin" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      );
    }

export default App;
