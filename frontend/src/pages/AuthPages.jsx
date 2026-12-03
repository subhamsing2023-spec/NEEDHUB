import { useCallback, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api';
import useAuth from '../context/useAuth';
import CustomerOAuthButtons from '../components/common/CustomerOAuthButtons';

function getAuthErrorMessage(error) {
  if (!error.response) {
    return error.code === 'ERR_NETWORK' || error.request
      ? 'Cannot connect to server. Please try again later.'
      : error.message || 'Unable to continue';
  }

  if (error.response.status === 401) return 'Incorrect email or password.';
  if (error.response.status === 503 && error.response.data?.message === 'Database connection problem') {
    return 'Database connection problem. Please try again later.';
  }
  if (error.response.status >= 500) return 'Something went wrong. Please try again later.';
  return error.response.data?.message || 'Unable to continue';
}

export function AuthPage({ mode, allowSocial = true, expectedRole }) {
  const { register, login, user } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '', termsAccepted: false });
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const completeOAuthSignIn = useCallback(() => navigate('/dashboard/customer'), [navigate]);

  if (user) return <Navigate to={`/dashboard/${user.role}`} replace />;
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    try {
      if (mode === 'register') {
        if (form.password !== form.confirmPassword) throw new Error('Passwords do not match');
        if (!form.termsAccepted) throw new Error('Please accept the terms');
        const account = await register({ ...form, role: 'customer' });
        toast.success('Account created');
        navigate(`/dashboard/${account.role}`);
      } else {
        const account = await login(form.email, form.password, expectedRole);
        toast.success('Welcome back');
        navigate(`/dashboard/${account.role}`);
      }
    } catch (error) {
      toast.error(getAuthErrorMessage(error));
    }
  };

  return (
    <main className="auth-page">
      <Link className="brand auth-brand" to="/"><span>NEED</span>HUB</Link>
      <form className="auth-card" onSubmit={submit}>
        <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p>{mode === 'login' ? 'Sign in to manage your NEEDHUB services.' : 'Create a customer account to book trusted local services.'}</p>
        {mode === 'register' && <label>Full name<input name="name" value={form.name} onChange={update} required /></label>}
        <label>{mode === 'login' ? 'Email or phone number' : 'Email address'}<input type={mode === 'login' ? 'text' : 'email'} name="email" value={form.email} onChange={update} required /></label>
        {mode === 'register' && <label>Phone number<input name="phone" value={form.phone} onChange={update} required /></label>}
        <label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} name="password" value={form.password} onChange={update} minLength={8} required /><button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Hide' : 'Show'}</button></div></label>
        {mode === 'register' && (
          <>
            <label>Confirm password<input type="password" name="confirmPassword" value={form.confirmPassword} onChange={update} minLength={8} required /></label>
            <label className="checkbox"><input type="checkbox" name="termsAccepted" checked={form.termsAccepted} onChange={update} /> I agree to the Terms and Privacy Policy</label>
          </>
        )}
        {mode === 'login' && <div className="auth-options"><Link to="/forgot-password">Forgot password?</Link></div>}
        <button className="btn btn-primary auth-submit" type="submit">{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        {allowSocial && <CustomerOAuthButtons onAuthenticated={completeOAuthSignIn} />}
        <small className="auth-switch">{mode === 'login' ? <>New to NEEDHUB? <Link to={expectedRole === 'provider' ? '/provider/register' : '/register'}>Create account</Link></> : <>Already have an account? <Link to={expectedRole === 'provider' ? '/provider/login' : '/customer/login'}>Sign in</Link></>}</small>
        {expectedRole === 'provider'
          ? <small className="auth-switch">Need a customer account? <Link to="/customer/login">Customer sign in</Link></small>
          : <small className="auth-switch">Offering services? <Link to="/provider/register">Register as a provider</Link> · <Link to="/provider/login">Provider sign in</Link></small>}
      </form>
    </main>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setResetToken(data.resetToken || '');
      toast.success(data.message || 'If that account exists, a reset link has been sent');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to request password reset');
    }
  };
  return (
    <main className="auth-page">
      <Link className="brand auth-brand" to="/"><span>NEED</span>HUB</Link>
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Reset your password</h1>
        <p>Enter your account email. We will send reset instructions if the account exists.</p>
        <label>Email address<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <button className="btn btn-primary auth-submit">Send reset link</button>
        {resetToken && <div className="reset-dev-token"><strong>Development reset token:</strong><Link to={`/reset-password?token=${resetToken}`}>Open reset form</Link></div>}
        <small className="auth-switch"><Link to="/login">Back to sign in</Link></small>
      </form>
    </main>
  );
}

export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const navigate = useNavigate();
  const token = new URLSearchParams(window.location.search).get('token');
  const submit = async (event) => {
    event.preventDefault();
    if (password !== confirmPassword) return toast.error('Passwords do not match');
    try {
      await api.post('/auth/reset-password', { token, password });
      toast.success('Password reset successful');
      navigate('/login');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to reset password');
    }
  };
  return (
    <main className="auth-page">
      <Link className="brand auth-brand" to="/"><span>NEED</span>HUB</Link>
      <form className="auth-card" onSubmit={submit}>
        <h1>Choose a new password</h1>
        <p>Your reset link is valid for 30 minutes.</p>
        <label>New password<input type="password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label>Confirm password<input type="password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
        <button className="btn btn-primary auth-submit" disabled={!token}>Reset password</button>
      </form>
    </main>
  );
}
