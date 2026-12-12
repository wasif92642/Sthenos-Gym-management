import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Target, Plus, X, Phone, MessageCircle, Trash2, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { leadAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../components/Shared';
import { localISODate } from '../utils/format';

const COLUMNS = [['new', 'New'], ['contacted', 'Contacted'], ['trial', 'Trial'], ['won', 'Joined'], ['lost', 'Lost']];
const SOURCES = ['Walk-in', 'Referral', 'Instagram', 'Facebook', 'WhatsApp', 'Website', 'Other'];
const EMPTY = { name: '', phone: '', email: '', source: 'Walk-in', interest: '', follow_up_date: '', notes: '' };

export default function Leads() {
  const { admin } = useAuth();
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const canDelete = ['super_admin', 'admin'].includes(admin?.role);
  const today = localISODate();

  const load = useCallback(() => leadAPI.list().then((r) => setLeads(r.data.data)).catch(() => toast.error('Failed to load leads.')).finally(() => setLoading(false)), []);
  useEffect(() => { load(); }, [load]);

  const act = async (fn, msg) => {
    try { await fn(); if (msg) toast.success(msg); await load(); return true; }
    catch (err) { toast.error(err.response?.data?.message || 'Request failed.'); return false; }
  };

  const save = async (e) => {
    e.preventDefault(); setSaving(true);
    const body = { ...form, follow_up_date: form.follow_up_date || null };
    const ok = await act(() => (form.id ? leadAPI.update(form.id, body) : leadAPI.create(body)), 'Saved.');
    setSaving(false);
    if (ok) setForm(null);
  };

  const waLink = (l) => (l.phone ? `https://wa.me/${l.phone.replace(/\D/g, '').replace(/^0/, '')}` : null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dueCount = leads.filter((l) => !['won', 'lost'].includes(l.status) && l.follow_up_date && String(l.follow_up_date).slice(0, 10) <= today).length;

  if (loading) return <div className="loading"><div className="spinner" /></div>;

  return (
    <div>
      <div className="page-header">
        <h1><Target size={20} /> Leads</h1>
        <p>Track enquiries from first contact to joining.{dueCount > 0 && <> <b style={{ color: 'var(--danger, #c62839)' }}>{dueCount} follow-up{dueCount > 1 ? 's' : ''} due.</b></>}</p>
        <div className="page-actions"><button className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}><Plus size={15} /> Add lead</button></div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(210px, 1fr))', gap: '0.75rem', overflowX: 'auto', paddingBottom: 8 }}>
        {COLUMNS.map(([key, label]) => {
          const items = leads.filter((l) => l.status === key);
          return (
            <div key={key} className="card" style={{ padding: '0.75rem', background: 'var(--bg-secondary)', minHeight: 200 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontWeight: 600, fontSize: 13 }}>
                {label} <span className="pill-count">{items.length}</span>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {items.map((l) => {
                  const overdue = l.follow_up_date && String(l.follow_up_date).slice(0, 10) <= today && !['won', 'lost'].includes(key);
                  return (
                    <div key={l.id} className="card" style={{ padding: '0.6rem 0.7rem', fontSize: 13 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <b style={{ cursor: 'pointer' }} onClick={() => setForm({ ...l, follow_up_date: l.follow_up_date ? String(l.follow_up_date).slice(0, 10) : '' })}>{l.name}</b>
                        {canDelete && <button className="btn btn-ghost btn-icon" aria-label="Delete" onClick={() => window.confirm(`Delete ${l.name}?`) && act(() => leadAPI.remove(l.id), 'Deleted.')}><Trash2 size={13} /></button>}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>{[l.source, l.interest].filter(Boolean).join(' · ')}</div>
                      {l.follow_up_date && <div style={{ fontSize: 12, color: overdue ? 'var(--danger, #c62839)' : 'inherit' }}>Follow up {formatDate(l.follow_up_date)}</div>}
                      <div style={{ display: 'flex', gap: 4, marginTop: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        {l.phone && <a className="btn btn-ghost btn-icon" href={`tel:${l.phone}`} aria-label="Call"><Phone size={13} /></a>}
                        {waLink(l) && <a className="btn btn-ghost btn-icon" href={waLink(l)} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={13} /></a>}
                        <select className="form-control" style={{ height: 26, fontSize: 12, width: 'auto', marginInlineStart: 'auto' }} value={l.status}
                          onChange={(e) => act(() => leadAPI.update(l.id, { status: e.target.value }))}>
                          {COLUMNS.map(([k, lb]) => <option key={k} value={k}>{lb}</option>)}
                        </select>
                      </div>
                      {key === 'won' && <Link to="/register" className="btn btn-secondary btn-sm" style={{ marginTop: 6 }}><UserPlus size={13} /> Register member</Link>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {form && (
        <div className="modal-overlay" onMouseDown={() => setForm(null)}>
          <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="modal-header">
              <h2>{form.id ? 'Edit lead' : 'Add lead'}</h2>
              <button type="button" className="modal-close" onClick={() => setForm(null)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="form-group"><label>Name</label><input required className="form-control" value={form.name} onChange={set('name')} autoFocus /></div>
            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label>Phone</label><input className="form-control" value={form.phone || ''} onChange={set('phone')} /></div>
              <div className="form-group"><label>Email</label><input type="email" className="form-control" value={form.email || ''} onChange={set('email')} /></div>
              <div className="form-group"><label>Source</label>
                <select className="form-control" value={form.source || ''} onChange={set('source')}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="form-group"><label>Follow-up date</label><input type="date" className="form-control" value={form.follow_up_date || ''} onChange={set('follow_up_date')} /></div>
            </div>
            <div className="form-group"><label>Interested in</label><input className="form-control" placeholder="e.g. Premium, weight loss" value={form.interest || ''} onChange={set('interest')} /></div>
            <div className="form-group"><label>Notes</label><textarea className="form-control" rows={3} value={form.notes || ''} onChange={set('notes')} /></div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
