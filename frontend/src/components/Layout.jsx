import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import {
  LayoutDashboard, Users, UserPlus, List, CreditCard,
  Settings, LogOut, Dumbbell, Menu, X, Bell, FileText,
  Volume2, VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFeeAlerts } from '../context/FeeAlertContext';
import { useTheme } from '../context/ThemeContext';
import './Layout.css';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/active-customers', icon: Users, label: 'Active Customers' },
  { to: '/register', icon: UserPlus, label: 'Register Customer' },
  { to: '/customers', icon: List, label: 'All Customers' },
  { to: '/fees', icon: CreditCard, label: 'Fee Management' },
  { to: '/pdf-designer', icon: FileText, label: 'PDF Designer' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export default function Layout() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { alertCount, soundEnabled, toggleSound } = useFeeAlerts();
  const { theme } = useTheme();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="layout">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-brand">
            {theme?.app_logo_path ? (
              <img
                src={`/uploads/${theme.app_logo_path}`}
                alt={theme?.gym_name || 'App logo'}
                className="sidebar-app-logo-lg"
              />
            ) : (
              <Dumbbell className="logo-icon" />
            )}
            <div className="sidebar-brand-text">
              <h2>{theme?.gym_name || 'STHENOS GYM'}</h2>
            </div>
          </div>
          <button className="sidebar-close" onClick={() => setSidebarOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={20} />
              <span>{label}</span>
              {to === '/fees' && alertCount > 0 && (
                <span className="nav-badge">{alertCount}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="admin-info">
            <div className="admin-avatar">{admin?.fullName?.[0] || admin?.username?.[0] || 'A'}</div>
            <div>
              <p className="admin-name">{admin?.fullName || admin?.username}</p>
              <p className="admin-role">{admin?.role?.replace('_', ' ')}</p>
            </div>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="main-content">
        <header className="topbar">
          <button className="menu-toggle" onClick={() => setSidebarOpen(true)}>
            <Menu size={22} />
          </button>
          <div className="topbar-title">Customer Management System</div>
          <button
            className="btn btn-sm btn-secondary"
            onClick={toggleSound}
            title={soundEnabled ? 'Mute fee alert sound' : 'Enable fee alert sound'}
            style={{ marginLeft: 'auto' }}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {soundEnabled ? 'Sound On' : 'Sound Off'}
          </button>
          {alertCount > 0 && (
            <div className="topbar-alert" onClick={() => navigate('/fees')} style={{ cursor: 'pointer' }} title="View fee alerts">
              <Bell size={16} />
              <span>{alertCount} fee alert{alertCount > 1 ? 's' : ''}</span>
            </div>
          )}
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
