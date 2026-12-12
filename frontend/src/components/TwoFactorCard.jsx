import { useState } from 'react';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { ShieldCheck } from 'lucide-react';
import { authAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

/** Settings card: enrol / disable TOTP two-factor authentication. */
export default function TwoFactorCard() {
  const { admin, setAdmin } = useAuth();
  const enabled = Boolean(admin?.twoFactorEnabled);
  const [setup, setSetup] = useState(null); // { secret, qr }
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (twoFactorEnabled) => {
    const next = { ...admin, twoFactorEnabled };
    localStorage.setItem('admin', JSON.stringify(next));
    setAdmin(next);
  };

  const start = async () => {
    setBusy(true);
    try {
      const res = await authAPI.twoFactorSetup();
      const { secret, otpauthUri } = res.data.data;
      setSetup({ secret, qr: await QRCode.toDataURL(otpauthUri, { margin: 1, width: 192 }) });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not start setup.');
    } finally { setBusy(false); }
  };

  const confirm = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await authAPI.twoFactorEnable({ code });
      toast.success('Two-factor authentication enabled.');
      setSetup(null); setCode(''); update(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid code.');
    } finally { setBusy(false); }
  };

  const disable = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await authAPI.twoFactorDisable({ password, code });
      toast.success('Two-factor authentication disabled.');
      setPassword(''); setCode(''); update(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not disable.');
    } finally { setBusy(false); }
  };

  return (
    <div className="card">
      <h3 className="card-title" style={{ marginBottom: '0.25rem' }}><ShieldCheck size={16} /> Two-factor authentication</h3>
      <p className="muted" style={{ marginBottom: '1rem', fontSize: 13 }}>
        Require a 6-digit code from an authenticator app (Google Authenticator, Authy, 1Password) when signing in.
      </p>

      {!enabled && !setup && (
        <button className="btn btn-primary btn-sm" onClick={start} disabled={busy}>Set up 2FA</button>
      )}

      {!enabled && setup && (
        <form onSubmit={confirm} style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <img src={setup.qr} alt="2FA QR code" width={192} height={192} style={{ borderRadius: 8, border: '1px solid var(--border)' }} />
          <div style={{ maxWidth: 320 }}>
            <p style={{ fontSize: 13, marginBottom: 8 }}>Scan the QR code, or enter this key manually:</p>
            <code style={{ display: 'block', marginBottom: 12, wordBreak: 'break-all' }}>{setup.secret}</code>
            <div className="form-group">
              <label>Code from your app</label>
              <input className="form-control" inputMode="numeric" maxLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary btn-sm" disabled={busy || code.length !== 6}>Verify &amp; enable</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSetup(null)}>Cancel</button>
            </div>
          </div>
        </form>
      )}

      {enabled && (
        <form onSubmit={disable} style={{ maxWidth: 360 }}>
          <p style={{ fontSize: 13, marginBottom: 12 }}><span className="badge badge-success">Enabled</span> Your account requires a code at sign-in.</p>
          <div className="form-group">
            <label>Password</label>
            <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <div className="form-group">
            <label>Current code</label>
            <input className="form-control" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
          </div>
          <button className="btn btn-secondary btn-sm" disabled={busy}>Disable 2FA</button>
        </form>
      )}
    </div>
  );
}
