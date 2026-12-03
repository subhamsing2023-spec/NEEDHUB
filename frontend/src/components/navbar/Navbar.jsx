import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Bell, LayoutDashboard, Menu, Search, UserRound, X } from 'lucide-react';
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
      <Link className="brand" to="/" onClick={() => setMenuPath(null)}><span>NEED</span>HUB</Link>
      <nav className={open ? 'nav-links open' : 'nav-links'} aria-label="Main navigation">
        <NavLink to="/" end onClick={() => setMenuPath(null)}>Home</NavLink>
        <NavLink to="/browse" onClick={() => setMenuPath(null)}>Browse</NavLink>
        <NavLink to="/about" onClick={() => setMenuPath(null)}>About</NavLink>
        <NavLink to="/contact" onClick={() => setMenuPath(null)}>Contact</NavLink>
        {!user && <div className="nav-auth-links"><Link className="btn btn-soft" to="/login" onClick={() => setMenuPath(null)}>Log in</Link><Link className="btn btn-primary" to="/register" onClick={() => setMenuPath(null)}>Register</Link></div>}
      </nav>
      <div className="navbar-actions">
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
