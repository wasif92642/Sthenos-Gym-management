import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard, Users, UserPlus, List, CreditCard, Settings, LogOut, Dumbbell, Menu,
  FileText, Volume2, VolumeX, Sparkles, Languages, Search, Sun, Moon, CalendarCheck,
  Wallet, ShieldCheck, ScrollText, CalendarDays, Target, PanelLeftClose, PanelLeftOpen, ChevronsUpDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFeeAlerts } from '../context/FeeAlertContext';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../context/I18nContext';
import CommandPalette from './CommandPalette';
import NotificationBell from './NotificationBell';
import './Layout.css';

const NAV = [
  { items: [{ to: '/', icon: LayoutDashboard, key: 'nav.dashboard' }] },
  {
    title: 'nav.sec.members',
    items: [
      { to: '/active-customers', icon: Users, key: 'nav.active' },
      { to: '/customers', icon: List, key: 'nav.customers' },
      { to: '/register', icon: UserPlus, key: 'nav.register' },
      { to: '/attendance', icon: CalendarCheck, key: 'nav.attendance' },
      { to: '/classes', icon: CalendarDays, key: 'nav.classes' },
      { to: '/leads', icon: Target, key: 'nav.leads' },
    ],
  },
  {
    title: 'nav.sec.finance',
    items: [
      { to: '/fees', icon: CreditCard, key: 'nav.fees', badge: true },
      { to: '/finance', icon: Wallet, key: 'nav.finance', roles: ['super_admin', 'admin'] },
    ],
  },
  { title: 'nav.sec.intelligence', items: [{ to: '/ai', icon: Sparkles, key: 'nav.ai' }] },
  {
    title: 'nav.sec.admin',
    items: [
      { to: '/staff', icon: ShieldCheck, key: 'nav.staff', roles: ['super_admin'] },
      { to: '/audit', icon: ScrollText, key: 'nav.audit', roles: ['super_admin'] },
      { to: '/pdf-designer', icon: FileText, key: 'nav.pdf' },
      { to: '/settings', icon: Settings, key: 'nav.settings' },
    ],
  },
];

export default function Layout() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const { alertCount, soundEnabled, toggleSound } = useFeeAlerts();
  const { theme, mode, toggleMode } = useTheme();
  const { t, lang, setLang, languages } = useI18n();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === '1');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => { localStorage.setItem('sidebar-collapsed', collapsed ? '1' : '0'); }, [collapsed]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    const onClick = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, []);

  const handleLogout = () => { logout(); navigate('/login'); };
  const role = admin?.role;
  const initial = (admin?.fullName || admin?.full_name || admin?.username || 'A')[0];
  const displayName = admin?.fullName || admin?.full_name || admin?.username;

  return (
    <div className={`layout ${collapsed ? 'is-collapsed' : ''}`}>
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          {theme?.app_logo_path ? (
            <img src={`/uploads/${theme.app_logo_path}`} alt="" className="brand-logo" />
          ) : (
            <span className="brand-mark"><Dumbbell size={18} /></span>
          )}
          <span className="brand-name">{theme?.gym_name || 'STHENOS GYM'}</span>
        </div>

        <nav className="sidebar-nav">
          {NAV.map((group, gi) => {
            const items = group.items.filter((i) => !i.roles || i.roles.includes(role));
            if (!items.length) return null;
            return (
              <div className="nav-group" key={gi}>
                {group.title && <div className="nav-group-title">{t(group.title)}</div>}
                {items.map(({ to, icon: Icon, key, badge }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    title={collapsed ? t(key) : undefined}
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon size={18} strokeWidth={1.9} />
                    <span className="nav-label">{t(key)}</span>
                    {badge && alertCount > 0 && <span className="nav-badge">{alertCount}</span>}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button className="nav-link collapse-btn" onClick={() => setCollapsed((c) => !c)} title={collapsed ? t('nav.expand') : t('nav.collapse')}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span className="nav-label">{t('nav.collapse')}</span>
          </button>
        </div>
      </aside>

      {mobileOpen && <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />}

      <div className="main-content">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon menu-toggle" onClick={() => setMobileOpen(true)} aria-label="Menu">
            <Menu size={20} />
          </button>

          <button className="search-trigger" onClick={() => setPaletteOpen(true)}>
            <Search size={15} />
            <span>{t('search.placeholder')}</span>
            <kbd>Ctrl K</kbd>
          </button>

          <div className="topbar-actions">
            <label className="lang-switch" title={t('common.language')}>
              <Languages size={15} />
              <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('common.language')}>
                {languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </label>

            <button
              className="btn btn-ghost btn-icon"
              onClick={toggleSound}
              title={soundEnabled ? t('topbar.soundOn') : t('topbar.soundOff')}
              aria-label={soundEnabled ? t('topbar.soundOn') : t('topbar.soundOff')}
            >
              {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>

            <button
              className="btn btn-ghost btn-icon"
              onClick={toggleMode}
              title={mode === 'dark' ? t('topbar.lightMode') : t('topbar.darkMode')}
              aria-label={mode === 'dark' ? t('topbar.lightMode') : t('topbar.darkMode')}
            >
              {mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <NotificationBell />

            <div className="user-menu" ref={menuRef}>
              <button className="user-trigger" onClick={() => setMenuOpen((o) => !o)} aria-haspopup="menu" aria-expanded={menuOpen}>
                <span className="avatar">{initial}</span>
                <span className="user-text">
                  <span className="user-name">{displayName}</span>
                  <span className="user-role">{role?.replace('_', ' ')}</span>
                </span>
                <ChevronsUpDown size={14} className="muted" />
              </button>
              {menuOpen && (
                <div className="dropdown" role="menu">
                  <div className="dropdown-head">
                    <strong>{displayName}</strong>
                    <span>{admin?.email}</span>
                  </div>
                  <button className="dropdown-item" onClick={() => { setMenuOpen(false); navigate('/settings'); }}>
                    <Settings size={15} /> {t('nav.settings')}
                  </button>
                  <button className="dropdown-item danger" onClick={handleLogout}>
                    <LogOut size={15} /> {t('nav.logout')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} navItems={NAV} role={role} />}
    </div>
  );
}
