import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Plus, KeyRound, X } from 'lucide-react';
import { staffAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { LoadingSpinner, formatDate } from '../components/Shared';
import toast from 'react-hot-toast';

const ROLES = ['super_admin', 'admin', 'staff'];
const EMPTY = { username: '', email: '', full_name: '', role: 'staff', password: '' };
const ROLE_DESC = { super_admin: 'staff.role.super', admin: 'staff.role.admin', staff: 'staff.role.staff' };

export default function Staff() {
  const { t } = useI18n();
  const { admin } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try { setRows((await staffAPI.list()).data.data); } catch { toast.error('Failed to load staff'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (fn, okMsg) => {
    setSaving(true);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
      await load();
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Request failed');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const create = async (e) => {
    e.preventDefault();
    if (await act(() => staffAPI.create(form), t('staff.created'))) setForm(null);
  };

  const reset = async (e) => {
    e.preventDefault();
    if (await act(() => staffAPI.update(resetFor.id, { password: newPassword }), t('staff.passwordReset'))) {
      setResetFor(null);
      setNewPassword('');
    }
  };

  if (loading) return <div className="page"><LoadingSpinner /></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1><ShieldCheck size={22} /> {t('nav.staff')}</h1>
          <p>{t('staff.subtitle')}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}><Plus size={15} /> {t('staff.add')}</button>
      </div>

      <div className="grid-3 mb-1">
        {ROLES.map((r) => (
          <div className="card" key={r}>
            <strong style={{ textTransform: 'capitalize' }}>{r.replace('_', ' ')}</strong>
            <p className="ai-muted" style={{ marginTop: 4 }}>{t(ROLE_DESC[r])}</p>
          </div>
        ))}
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr><th>{t('staff.name')}</th><th>{t('staff.username')}</th><th>{t('staff.role')}</th><th>{t('staff.status')}</th><th>{t('staff.since')}</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const self = r.id === admin?.id;
              return (
                <tr key={r.id}>
                  <td>
                    <div className="list-main">
                      <span className="list-title">{r.full_name} {self && <span className="pill-count">{t('staff.you')}</span>}</span>
                      <span className="list-meta">{r.email}</span>
                    </div>
                  </td>
                  <td>{r.username}</td>
                  <td>
                    <select
                      className="form-control"
                      style={{ width: 150, height: 30 }}
                      value={r.role}
                      disabled={self || saving}
                      onChange={(e) => act(() => staffAPI.update(r.id, { role: e.target.value }), t('staff.updated'))}
                    >
                      {ROLES.map((x) => <option key={x} value={x}>{x.replace('_', ' ')}</option>)}
                    </select>
                  </td>
                  <td>
                    <span className={`badge ${r.is_active ? 'badge-active' : 'badge-inactive'}`}>{r.is_active ? t('staff.active') : t('staff.disabled')}</span>
                    {r.totp_enabled ? <span className="badge badge-active" style={{ marginInlineStart: 4 }}>2FA</span> : null}
                    {r.is_locked ? <span className="badge badge-inactive" style={{ marginInlineStart: 4 }}>Locked</span> : null}
                  </td>
                  <td>{formatDate(r.created_at)}</td>
                  <td style={{ textAlign: 'end', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setResetFor(r)}><KeyRound size={14} /> {t('staff.resetPassword')}</button>
                    {r.is_locked ? <button className="btn btn-ghost btn-sm" disabled={saving} onClick={() => act(() => staffAPI.update(r.id, { unlock: true }), 'Unlocked.')}>Unlock</button> : null}
                    {!self && r.totp_enabled ? <button className="btn btn-ghost btn-sm" disabled={saving} onClick={() => window.confirm(`Turn off 2FA for ${r.full_name}?`) && act(() => staffAPI.update(r.id, { reset_2fa: true }), '2FA reset.')}>Reset 2FA</button> : null}
                    {!self && (
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={saving}
                        style={{ marginInlineStart: 6 }}
                        onClick={() => act(() => staffAPI.update(r.id, { is_active: !r.is_active }), t('staff.updated'))}
                      >
                        {r.is_active ? t('staff.disable') : t('staff.enable')}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="modal-overlay" onMouseDown={() => setForm(null)}>
          <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={create}>
            <div className="modal-header">
              <h2>{t('staff.add')}</h2>
              <button type="button" className="modal-close" onClick={() => setForm(null)} aria-label={t('common.close')}><X size={18} /></button>
            </div>
            <div className="form-row">
              <div className="form-group"><label>{t('staff.name')}</label><input required className="form-control" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoFocus /></div>
              <div className="form-group"><label>{t('staff.username')}</label><input required className="form-control" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" /></div>
              <div className="form-group"><label>Email</label><input required type="email" className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div className="form-group">
                <label>{t('staff.role')}</label>
                <select className="form-control" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {ROLES.map((x) => <option key={x} value={x}>{x.replace('_', ' ')}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label>{t('staff.password')}</label>
              <input required type="password" minLength={8} className="form-control" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
              <small>{t('staff.passwordHint')}</small>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setForm(null)}>{t('common.cancel')}</button>
              <button className="btn btn-primary" disabled={saving}>{t('staff.create')}</button>
            </div>
          </form>
        </div>
      )}

      {resetFor && (
        <div className="modal-overlay" onMouseDown={() => setResetFor(null)}>
          <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={reset}>
            <div className="modal-header">
              <h2>{t('staff.resetPassword')} — {resetFor.full_name}</h2>
              <button type="button" className="modal-close" onClick={() => setResetFor(null)} aria-label={t('common.close')}><X size={18} /></button>
            </div>
            <div className="form-group">
              <label>{t('staff.password')}</label>
              <input required type="password" minLength={8} className="form-control" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" autoFocus />
              <small>{t('staff.passwordHint')}</small>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setResetFor(null)}>{t('common.cancel')}</button>
              <button className="btn btn-primary" disabled={saving}>{t('common.save')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
