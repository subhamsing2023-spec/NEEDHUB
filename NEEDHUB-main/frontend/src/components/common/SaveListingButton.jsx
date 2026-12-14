import { useState } from 'react';
import { Heart } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api from '../../api';
import useAuth from '../../context/useAuth';

export default function SaveListingButton({ listingId }) {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const isSaved = (user?.savedListings || []).includes(String(listingId));

  if (user && user.role !== 'customer') return null;

  const toggleSaved = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    setSaving(true);
    try {
      if (isSaved) {
        await api.delete(`/users/saved-listings/${listingId}`);
        setUser((current) => ({ ...current, savedListings: current.savedListings.filter((id) => id !== String(listingId)) }));
        toast.success('Removed from saved listings');
      } else {
        await api.post(`/users/saved-listings/${listingId}`);
        setUser((current) => ({ ...current, savedListings: [...(current.savedListings || []), String(listingId)] }));
        toast.success('Listing saved');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update saved listings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <button className="btn btn-soft save-listing-button" type="button" aria-pressed={isSaved} disabled={saving} onClick={toggleSaved}>
      <Heart size={16} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved' : 'Save item'}
    </button>
  );
}
