import { useCallback, useEffect, useState } from 'react';
import { AuthContext } from './authContext';
import api from '../api';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [logoutPending, setLogoutPending] = useState(false);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    localStorage.removeItem('needhub_token');
    api.get('/auth/me')
      .then(({ data }) => {
        setUser(data.data);
        setSessionError('');
      })
      .catch((error) => {
        setUser(null);
        if (error.response?.status !== 401) {
          setSessionError(error.response?.data?.message || 'Unable to confirm your session. Check the API connection and refresh.');
          console.error('Session restoration failed:', error);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password, role) => {
    const route = role ? `/auth/${role}/login` : '/auth/login';
    const { data } = await api.post(route, { identifier: email, password });
    setUser(data.data.user);
    setSessionError('');
    return data.data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    setUser(data.data.user);
    setSessionError('');
    return data.data.user;
  };

  const registerProvider = async (payload) => {
    const { data } = await api.post('/auth/provider/register', payload);
    setUser(data.data.user);
    setSessionError('');
    return data.data;
  };

  const oauthLogin = useCallback(async (provider, credential) => {
    const body = provider === 'google' ? { credential } : { accessToken: credential };
    const { data } = await api.post(`/auth/oauth/${provider}`, body);
    setUser(data.data.user);
    setSessionError('');
    return data.data.user;
  }, []);

  const logout = async () => {
    setLogoutPending(true);
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      setSessionError('');
      setLogoutPending(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, logoutPending, sessionError, login, register, registerProvider, oauthLogin, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}
