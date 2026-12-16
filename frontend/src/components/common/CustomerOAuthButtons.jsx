import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import useAuth from '../../context/useAuth';

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const facebookAppId = import.meta.env.VITE_FACEBOOK_APP_ID;

export default function CustomerOAuthButtons({ onAuthenticated }) {
  const { oauthLogin } = useAuth();
  const googleButton = useRef(null);
  const [facebookReady, setFacebookReady] = useState(false);

  useEffect(() => {
    if (!googleClientId || !googleButton.current) return undefined;
    let active = true;
    const renderGoogleButton = () => {
      if (!active || !window.google?.accounts?.id || !googleButton.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          try {
            await oauthLogin('google', credential);
            onAuthenticated();
          } catch (error) {
            toast.error(error.response?.data?.message || 'Google sign-in failed');
          }
        },
      });
      window.google.accounts.id.renderButton(googleButton.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: Math.min(360, googleButton.current.clientWidth),
      });
    };
    const existingScript = document.querySelector('script[data-needhub-google]');
    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else if (existingScript) {
      existingScript.addEventListener('load', renderGoogleButton);
    } else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.needhubGoogle = 'true';
      script.onload = renderGoogleButton;
      script.onerror = () => toast.error('Google sign-in could not be loaded');
      document.head.appendChild(script);
    }
    return () => {
      active = false;
      existingScript?.removeEventListener('load', renderGoogleButton);
    };
  }, [oauthLogin, onAuthenticated]);

  useEffect(() => {
    if (!facebookAppId) return undefined;
    let active = true;
    const initializeFacebook = () => {
      if (!active || !window.FB) return;
      window.FB.init({
        appId: facebookAppId,
        cookie: false,
        xfbml: false,
        version: import.meta.env.VITE_FACEBOOK_GRAPH_VERSION || 'v23.0',
      });
      setFacebookReady(true);
    };
    window.fbAsyncInit = initializeFacebook;
    if (window.FB) initializeFacebook();
    else if (!document.querySelector('script[data-needhub-facebook]')) {
      const script = document.createElement('script');
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      script.async = true;
      script.defer = true;
      script.crossOrigin = 'anonymous';
      script.dataset.needhubFacebook = 'true';
      script.onerror = () => toast.error('Facebook sign-in could not be loaded');
      document.head.appendChild(script);
    }
    return () => {
      active = false;
      if (window.fbAsyncInit === initializeFacebook) delete window.fbAsyncInit;
    };
  }, []);

  if (!googleClientId && !facebookAppId) return null;

  const facebookSignIn = () => {
    if (!window.FB || !facebookReady) return;
    window.FB.login(async (response) => {
      if (!response.authResponse?.accessToken) return;
      try {
        await oauthLogin('facebook', response.authResponse.accessToken);
        onAuthenticated();
      } catch (error) {
        toast.error(error.response?.data?.message || 'Facebook sign-in failed');
      }
    }, { scope: 'email,public_profile' });
  };

  return (
    <div className="customer-oauth">
      {googleClientId && <div ref={googleButton} className="google-oauth-button" />}
      {facebookAppId && <button className="facebook-oauth-button" type="button" disabled={!facebookReady} onClick={facebookSignIn}>Continue with Facebook</button>}
      <p>Social sign-in creates customer accounts only.</p>
    </div>
  );
}
