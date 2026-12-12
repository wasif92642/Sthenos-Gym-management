import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CreditCard, Copy } from 'lucide-react';
import { paymentAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

/** Settings card: connect Stripe so members can pay fees online. Admin roles only. */
export default function PaymentsCard() {
  const { admin } = useAuth();
  const [cfg, setCfg] = useState(null);
  const [secretKey, setSecretKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const allowed = admin && ['super_admin', 'admin'].includes(admin.role);

  const load = () => paymentAPI.getConfig().then((r) => setCfg(r.data.data)).catch(() => {});
  useEffect(() => { if (allowed) load(); }, [allowed]);
  if (!allowed || !cfg) return null;

  const webhookUrl = `${window.location.origin}${cfg.webhookPath}`;

  const run = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); if (ok) toast.success(ok === true ? r.data.message : ok); await load(); return true; }
    catch (err) { toast.error(err.response?.data?.message || 'Request failed.'); return false; }
    finally { setBusy(false); }
  };

  const save = async (e) => {
    e.preventDefault();
    const body = {};
    if (secretKey) body.secret_key = secretKey.trim();
    if (webhookSecret) body.webhook_secret = webhookSecret.trim();
    if (!Object.keys(body).length) return;
    if (await run(() => paymentAPI.saveConfig(body), 'Saved.')) { setSecretKey(''); setWebhookSecret(''); }
  };

  return (
    <div className="card" style={{ marginBottom: '1.5rem' }}>
      <h3 className="card-title" style={{ marginBottom: '0.25rem' }}><CreditCard size={16} /> Online payments (Stripe)</h3>
      <p className="muted" style={{ fontSize: 13, marginBottom: '1rem' }}>
        Send members a secure payment link. Cards are handled on Stripe&apos;s page; fees are marked paid automatically and a receipt is generated.
        {cfg.mode && <> Mode: <span className={`badge ${cfg.mode === 'live' ? 'badge-active' : 'badge-inactive'}`}>{cfg.mode}</span></>}
      </p>

      <ol className="muted" style={{ fontSize: 13, paddingInlineStart: '1.1rem', marginBottom: '1rem', lineHeight: 1.7 }}>
        <li>In the Stripe dashboard copy your <b>secret key</b> (Developers → API keys). Use a <code>sk_test_…</code> key first.</li>
        <li>Add a webhook endpoint for <b>checkout.session.completed</b>, <b>checkout.session.async_payment_succeeded</b> and <b>checkout.session.expired</b> pointing to:
          <span style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
            <code style={{ wordBreak: 'break-all' }}>{webhookUrl}</code>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(webhookUrl); toast.success('Copied'); }}><Copy size={13} /></button>
          </span>
        </li>
        <li>Paste the webhook <b>signing secret</b> (<code>whsec_…</code>) below. Stripe needs a public HTTPS address, so use a tunnel such as the Stripe CLI while testing locally.</li>
      </ol>

      <form onSubmit={save} style={{ display: 'grid', gap: '0.75rem', maxWidth: 520 }}>
        <div className="form-group" style={{ margin: 0 }}>
          <label>Secret key {cfg.hasKey && <span className="muted">(saved {cfg.keyHint})</span>}</label>
          <input type="password" className="form-control" value={secretKey} onChange={(e) => setSecretKey(e.target.value)} placeholder={cfg.hasKey ? 'Leave blank to keep the saved key' : 'sk_test_…'} autoComplete="off" />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label>Webhook signing secret {cfg.hasWebhookSecret && <span className="muted">(saved)</span>}</label>
          <input type="password" className="form-control" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)} placeholder={cfg.hasWebhookSecret ? 'Leave blank to keep the saved secret' : 'whsec_…'} autoComplete="off" />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn btn-primary btn-sm" disabled={busy || (!secretKey && !webhookSecret)}>Save</button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !cfg.hasKey} onClick={() => run(() => paymentAPI.test(), true)}>Test connection</button>
          {(cfg.hasKey || cfg.hasWebhookSecret) && (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => paymentAPI.removeKeys(), 'Keys removed.')}>Remove keys</button>
          )}
          <label className="switch-row" style={{ marginInlineStart: 'auto' }}>
            <input type="checkbox" checked={cfg.enabled} disabled={busy}
              onChange={(e) => run(() => paymentAPI.saveConfig({ enabled: e.target.checked }), e.target.checked ? 'Online payments enabled.' : 'Online payments disabled.')} />
            <span>Enable online payments</span>
          </label>
        </div>
      </form>
    </div>
  );
}
