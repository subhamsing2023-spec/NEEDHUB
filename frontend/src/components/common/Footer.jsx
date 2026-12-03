import { Link } from 'react-router-dom';
import { ArrowUpRight, BriefcaseBusiness, Camera, Mail, Play, Users } from 'lucide-react';

export default function Footer() {
  const socialLinks = [
    ['Instagram', import.meta.env.VITE_NEEDHUB_INSTAGRAM_URL, Camera],
    ['Facebook', import.meta.env.VITE_NEEDHUB_FACEBOOK_URL, Users],
    ['LinkedIn', import.meta.env.VITE_NEEDHUB_LINKEDIN_URL, BriefcaseBusiness],
    ['YouTube', import.meta.env.VITE_NEEDHUB_YOUTUBE_URL, Play],
    ['Email', import.meta.env.VITE_NEEDHUB_CONTACT_EMAIL ? `mailto:${import.meta.env.VITE_NEEDHUB_CONTACT_EMAIL}` : '', Mail],
  ];
  const credits = import.meta.env.VITE_NEEDHUB_CREDITS || 'NEEDHUB Team';
  const privacyUrl = import.meta.env.VITE_NEEDHUB_PRIVACY_URL;
  const termsUrl = import.meta.env.VITE_NEEDHUB_TERMS_URL;

  return (
    <footer className="marketplace-footer">
      <div className="footer-columns">
        <section className="footer-about">
          <Link className="brand footer-brand" to="/"><span>NEED</span>HUB</Link>
          <p>Discover useful local products and services, shared by people and professionals across Odisha.</p>
          <strong>Your Local Marketplace in Odisha.</strong>
        </section>
        <section><h2>Quick links</h2><Link to="/">Home</Link><Link to="/browse">Browse Items</Link><Link to="/categories">Categories</Link><Link to="/about">About Us</Link><Link to="/my-listings">My Listings</Link><Link to="/dashboard/customer">Dashboard</Link></section>
        <section><h2>Support</h2><Link to="/contact">Contact Us</Link><Link to="/contact">Help Center</Link><Link to="/feedback">Feedback & Reviews</Link>{privacyUrl ? <a href={privacyUrl} target="_blank" rel="noreferrer">Privacy Policy <ArrowUpRight size={13} /></a> : <span className="footer-unconfigured">Privacy Policy · not published</span>}{termsUrl ? <a href={termsUrl} target="_blank" rel="noreferrer">Terms & Conditions <ArrowUpRight size={13} /></a> : <span className="footer-unconfigured">Terms & Conditions · not published</span>}</section>
        <section className="footer-social"><h2>Connect with us</h2>{socialLinks.map(([label, url, Icon]) => url ? <a key={label} href={url} target={url.startsWith('mailto:') ? undefined : '_blank'} rel={url.startsWith('mailto:') ? undefined : 'noreferrer'}>{Icon && <Icon size={16} />} {label} <ArrowUpRight size={13} /></a> : <span className="footer-unconfigured" key={label}>{label} · not configured</span>)}</section>
      </div>
      <div className="footer-bottom"><span>Copyright © 2026 NEEDHUB. All Rights Reserved.</span><span>Designed &amp; Developed by NEEDHUB Team.</span><span>Credits: {credits}</span></div>
    </footer>
  );
}
