import { useEffect, useState } from 'react';
import api from '../api';

export default function useOdishaLocations() {
  const [locations, setLocations] = useState({ state: 'Odisha', districts: [], cities: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/locations/odisha')
      .then(({ data }) => { if (active) setLocations(data.data); })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Odisha locations could not be loaded');
          console.error('Odisha locations could not be loaded:', requestError);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return { ...locations, loading, error };
}
