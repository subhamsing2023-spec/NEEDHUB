import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Bell, Camera, LayoutDashboard, Menu, Search, UserRound, X } from 'lucide-react';
import useAuth from '../../context/useAuth';

export default function Navbar({ onDashboardMenuToggle, dashboardMenuOpen = false }) {
  const { user } = useAuth();
  const [menuPath, setMenuPath] = useState(null);
  const location = useLocation();
  const open = menuPath === location.pathname;
  const isDashboard = location.pathname.startsWith('/dashboard/');
  const dashboardUrl = user ? `/dashboard/${user.role}` : '/login';
  const profileUrl = user ? `${dashboardUrl}?section=Profile` : '/login';
  const notificationsUrl = user ? `${dashboardUrl}?section=Notifications` : '/login';

  const toggleMenu = () => {
    if (isDashboard && onDashboardMenuToggle) onDashboardMenuToggle();
    else setMenuPath(open ? null : location.pathname);
  };

  return (
    <header className={`navbar${isDashboard ? ' navbar-dashboard' : ''}`}>
      <Link className="brand" to="/" onClick={() => setMenuPath(null)}>
        <svg className="brand-icon" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="nh-grad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#246bfd"/>
              <stop offset="100%" stopColor="#172033"/>
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="16" fill="url(#nh-grad)"/>
          <path d="M8 20v-7.5l8-5 8 5V20" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
          <rect x="13" y="15" width="6" height="5" rx="1" stroke="#fff" strokeWidth="1.8" fill="none"/>
        </svg>
        <span>NEED</span>HUB
      </Link>
      <nav className={open ? 'nav-links open' : 'nav-links'} aria-label="Main navigation">
        <NavLink to="/" end onClick={() => setMenuPath(null)}>Home</NavLink>
        <NavLink to="/browse" onClick={() => setMenuPath(null)}>Browse</NavLink>
        <NavLink to="/about" onClick={() => setMenuPath(null)}>About</NavLink>
        <NavLink to="/contact" onClick={() => setMenuPath(null)}>Contact</NavLink>
        {!user && <div className="nav-auth-links"><Link className="btn btn-soft" to="/login" onClick={() => setMenuPath(null)}>Log in</Link><Link className="btn btn-primary" to="/register" onClick={() => setMenuPath(null)}>Register</Link></div>}
      </nav>
      <div className="navbar-actions">
        <Link className="navbar-icon-link" to="/home-health-check" aria-label="AI Home Health Check" title="AI Home Health Check" onClick={() => setMenuPath(null)}><Camera /></Link>
        <Link className="navbar-icon-link" to="/browse" aria-label="Search listings" title="Search listings" onClick={() => setMenuPath(null)}><Search /></Link>
        {user && (
          <>
            <NavLink className="navbar-icon-link" to={notificationsUrl} aria-label="Notifications" title="Notifications" onClick={() => setMenuPath(null)}><Bell /></NavLink>
            <Link className="navbar-icon-link navbar-profile-link" to={profileUrl} aria-label="My profile" title="My profile" onClick={() => setMenuPath(null)}>
              {user.profileImage ? <img src={user.profileImage} alt="" /> : <UserRound />}
            </Link>
            <NavLink className="navbar-dashboard-link" to={dashboardUrl} title="Dashboard" onClick={() => setMenuPath(null)}><LayoutDashboard /><span>Dashboard</span></NavLink>
          </>
        )}
      </div>
      <button className="nav-toggle" type="button" onClick={toggleMenu} aria-label={isDashboard ? 'Toggle workspace navigation' : 'Toggle navigation'} aria-expanded={isDashboard ? dashboardMenuOpen : open}>
        {(isDashboard ? dashboardMenuOpen : open) ? <X /> : <Menu />}
      </button>
    </header>
  );
}
