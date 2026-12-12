import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Dumbbell, Eye, EyeOff, LogIn, CalendarCheck, Wallet, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../context/I18nContext';
import toast from 'react-hot-toast';
import './Login.css';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { theme } = useTheme();
  const { t, lang, setLang, languages } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get('expired') === '1') {
      toast.error(t('login.expired'), { duration: 5000 });
    }
  }, [searchParams, t]);

  const gymName = theme?.gym_name || 'STHENOS GYM';
  const logoUrl = theme?.app_logo_path ? `/uploads/${theme.app_logo_path}` : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(username, password, needsCode ? code : undefined);
      navigate('/');
    } catch (err) {
      if (err.response?.data?.code === 'TOTP_REQUIRED') {
        setNeedsCode(true);
      } else {
        toast.error(err.response?.data?.message || t('login.failed'));
      }
    } finally {
      setLoading(false);
    }
  };

  const points = [
    { icon: CalendarCheck, text: t('login.p1') },
    { icon: Wallet, text: t('login.p2') },
    { icon: Sparkles, text: t('login.p3') },
  ];

  return (
    <div className="login-page">
      <aside className="login-brand">
        <div className="login-brand-top">
          {logoUrl ? <img src={logoUrl} alt="" className="login-logo-img" /> : <span className="brand-mark"><Dumbbell size={18} /></span>}
          <span>{gymName}</span>
        </div>
        <div>
          <h2>{t('login.headline')}</h2>
          <ul>
            {points.map(({ icon: Icon, text }) => (
              <li key={text}><Icon size={16} /> {text}</li>
            ))}
          </ul>
        </div>
        <small>Dextor Technologies</small>
      </aside>

      <main className="login-main">
        <label className="login-lang">
          <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('common.language')}>
            {languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </label>

        <form onSubmit={handleSubmit} className="login-form">
          <h1>{t('login.title')}</h1>
          <p className="muted">{t('login.subtitle')}</p>

          <div className="form-group">
            <label htmlFor="username">{t('login.username')}</label>
            <input
              id="username"
              type="text"
              className="form-control login-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              autoFocus
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">{t('login.password')}</label>
            <div className="password-field">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                className="form-control login-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? t('login.hide') : t('login.show')}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          {needsCode && (
            <div className="form-group">
              <label htmlFor="totp">Authentication code</label>
              <input id="totp" className="form-control login-input" inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required autoFocus
                placeholder="6-digit code from your app" />
            </div>
          )}

          <button type="submit" className="btn btn-primary login-btn" disabled={loading}>
            {loading ? <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> : <><LogIn size={16} /> {t('login.submit')}</>}
          </button>
        </form>
      </main>
    </div>
  );
}
