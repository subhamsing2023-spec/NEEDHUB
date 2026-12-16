/**
 * EmailOtpVerify
 * A self-contained modal that:
 *   1. Sends an OTP to `email` on mount (or when "Resend" is clicked).
 *   2. Accepts the 6-digit code from the user.
 *   3. Calls POST /api/auth/otp/verify on the backend.
 *   4. Calls onVerified() on success so the parent can proceed.
 *   5. Calls onClose() when the user dismisses.
 *
 * Usage:
 *   <EmailOtpVerify email="user@example.com" onVerified={() => …} onClose={() => …} />
 */
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../api';

const RESEND_COOLDOWN = 60; // seconds

export default function EmailOtpVerify({ email, onVerified, onClose }) {
  const [otp, setOtp]       = useState(['', '', '', '', '', '']);
  const [sending, setSending]   = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown]   = useState(0);
  const inputRefs = useRef([]);
  const timerRef  = useRef(null);

  // Send OTP immediately when the modal opens
  useEffect(() => {
    sendOtp();
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCooldown = () => {
    setCooldown(RESEND_COOLDOWN);
    timerRef.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1) { clearInterval(timerRef.current); return 0; }
        return c - 1;
      });
    }, 1000);
  };

  const sendOtp = async () => {
    setSending(true);
    try {
      await api.post('/auth/otp/send', { email });
      toast.success(`Verification code sent to ${email}`);
      startCooldown();
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send verification code');
    } finally {
      setSending(false);
    }
  };

  const handleChange = (index, value) => {
    // Accept only digits; handle paste of full code
    const digits = value.replace(/\D/g, '').slice(0, 1);
    const next = [...otp];
    next[index] = digits;
    setOtp(next);
    if (digits && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setOtp(pasted.split(''));
      inputRefs.current[5]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const code = otp.join('');
    if (code.length !== 6) return toast.error('Enter the 6-digit code');
    setVerifying(true);
    try {
      await api.post('/auth/otp/verify', { email, otp: code });
      toast.success('Email verified!');
      onVerified();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Incorrect verification code');
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setVerifying(false);
    }
  };

  const codeComplete = otp.every((d) => d !== '');

  return (
    /* Overlay — reuses the existing auth-page backdrop colours via inline styles
       so we touch zero existing CSS */
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(23,32,51,.55)', backdropFilter: 'blur(3px)',
      display: 'grid', placeItems: 'center', padding: '16px',
    }}>
      <div style={{
        width: 'min(420px, 100%)', background: '#fff', borderRadius: '16px',
        padding: 'clamp(24px,5vw,40px)', boxShadow: '0 20px 60px rgba(23,32,51,.18)',
        display: 'grid', gap: '18px',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#172033' }}>
              Verify your email
            </h2>
            <p style={{ margin: '6px 0 0', fontSize: '14px', color: '#667085' }}>
              Enter the 6-digit code sent to <strong style={{ color: '#172033' }}>{email}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 32, height: 32, border: 0, borderRadius: '8px',
              background: '#f7f9fc', color: '#667085', cursor: 'pointer',
              fontSize: '18px', display: 'grid', placeItems: 'center',
            }}
            aria-label="Close"
          >×</button>
        </div>

        {/* OTP input row */}
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }} onPaste={handlePaste}>
          {otp.map((digit, i) => (
            <input
              key={i}
              ref={(el) => { inputRefs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              style={{
                width: '48px', height: '56px', textAlign: 'center',
                fontSize: '24px', fontWeight: 800, color: '#172033',
                border: `2px solid ${digit ? '#246bfd' : '#dfe5ef'}`,
                borderRadius: '10px', outline: 'none',
                transition: 'border-color .15s',
              }}
              aria-label={`Digit ${i + 1}`}
            />
          ))}
        </div>

        {/* Verify button */}
        <button
          type="button"
          onClick={handleVerify}
          disabled={!codeComplete || verifying}
          style={{
            width: '100%', height: '46px', border: 0, borderRadius: '10px',
            background: codeComplete && !verifying ? '#246bfd' : '#c5d9ff',
            color: '#fff', fontWeight: 750, fontSize: '15px', cursor: codeComplete && !verifying ? 'pointer' : 'default',
            transition: 'background .18s',
          }}
        >
          {verifying ? 'Verifying…' : 'Verify Email'}
        </button>

        {/* Resend */}
        <p style={{ margin: 0, textAlign: 'center', fontSize: '13px', color: '#667085' }}>
          Didn&apos;t receive the code?{' '}
          {cooldown > 0
            ? <span style={{ color: '#98a2b3' }}>Resend in {cooldown}s</span>
            : (
              <button
                type="button"
                onClick={sendOtp}
                disabled={sending}
                style={{
                  border: 0, background: 'none', color: '#246bfd',
                  fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: '13px',
                }}
              >
                {sending ? 'Sending…' : 'Resend code'}
              </button>
            )}
        </p>
      </div>
    </div>
  );
}
