import { NavLink } from 'react-router-dom';
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { mobilePublicLinks } from './dashboardNavigation';

export default function DashboardSidebar({
  groups, selectedPage, collapsed, mobileOpen, onToggleCollapse, onSelect, onClose, onLogout,
}) {
  return (
    <aside className={`sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-open' : ''}`}>
      <div className="sidebar-heading">
        <strong>Workspace</strong>
        <button className="sidebar-collapse-toggle" type="button" onClick={onToggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
      </div>
      <nav className="sidebar-public-links" aria-label="Public navigation">
        {mobilePublicLinks.map(({ icon: Icon, label, path }) => (
          <NavLink key={label} to={path} onClick={onClose} title={label}><Icon /><span>{label}</span></NavLink>
        ))}
      </nav>
      <nav className="sidebar-groups" aria-label="Dashboard navigation">
        {groups.map(({ group, items }) => (
          <section className="sidebar-group" key={group}>
            <span className="sidebar-group-title">{group}</span>
            {items.map(({ label, icon: Icon, section, path }) => path ? (
              <NavLink key={label} to={path} end className={({ isActive }) => `sidebar-item${isActive ? ' selected' : ''}`} onClick={onClose} title={collapsed ? label : undefined}>
                <Icon /><span>{label}</span>
              </NavLink>
            ) : (
              <button
                className={`sidebar-item${selectedPage === section ? ' selected' : ''}`}
                key={label}
                type="button"
                onClick={() => { onSelect(section); onClose(); }}
                aria-current={selectedPage === section ? 'page' : undefined}
                title={collapsed ? label : undefined}
              >
                <Icon /><span>{label}</span>
              </button>
            ))}
          </section>
        ))}
      </nav>
      <button className="logout" type="button" onClick={onLogout} title={collapsed ? 'Logout' : undefined}><LogOut /><span>Logout</span></button>
    </aside>
  );
}
