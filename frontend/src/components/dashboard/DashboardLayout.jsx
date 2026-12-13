import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import useAuth from '../../context/useAuth';
import Navbar from '../navbar/Navbar';
import DashboardSidebar from './DashboardSidebar';
import { dashboardNavigation } from './dashboardNavigation';
import NotificationCenter from './NotificationCenter';

const sidebarStorageKey = 'needhub.dashboard.sidebar-collapsed';

export default function DashboardLayout({ role, selectedPage, onSelect, children }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(sidebarStorageKey) === 'true');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(sidebarStorageKey, String(collapsed));
  }, [collapsed]);

  const handleLogout = async () => {
    setMobileOpen(false);
    navigate('/', { replace: true });
    try {
      await logout();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Your session was cleared, but the server could not confirm logout');
    }
  };

  return (
    <>
      <Navbar onDashboardMenuToggle={() => setMobileOpen((open) => !open)} dashboardMenuOpen={mobileOpen} />
      <div className={`dashboard dashboard-shell${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}>
        <DashboardSidebar
          groups={dashboardNavigation[role]}
          selectedPage={selectedPage}
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onToggleCollapse={() => setCollapsed((value) => !value)}
          onSelect={onSelect}
          onClose={() => setMobileOpen(false)}
          onLogout={handleLogout}
        />
        {mobileOpen && <button className="sidebar-backdrop" type="button" aria-label="Close dashboard navigation" onClick={() => setMobileOpen(false)} />}
        <main className="dashboard-main">
          {role !== 'admin' && <div className="dashboard-utility-bar"><NotificationCenter forceOpen={selectedPage === 'Notifications'} /></div>}
          {children}
        </main>
      </div>
    </>
  );
}

export function CustomerDashboardLayout({ selectedPage, onSelect, children }) {
  return <DashboardLayout role="customer" selectedPage={selectedPage} onSelect={onSelect}>{children}</DashboardLayout>;
}

export function ProviderDashboardLayout({ selectedPage, onSelect, children }) {
  return <DashboardLayout role="provider" selectedPage={selectedPage} onSelect={onSelect}>{children}</DashboardLayout>;
}

export function AdminDashboardLayout({ selectedPage, onSelect, children }) {
  return <DashboardLayout role="admin" selectedPage={selectedPage} onSelect={onSelect}>{children}</DashboardLayout>;
}
