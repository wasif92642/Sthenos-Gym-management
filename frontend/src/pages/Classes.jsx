import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, Plus, X, Users, Check, Ban } from 'lucide-react';
import { classAPI, customerAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { localISODate } from '../utils/format';

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const EMPTY = { name: '', trainer: '', weekday: 1, start_time: '18:00', duration_min: 60, capacity: 20 };

export default function Classes() {
  const { admin } = useAuth();
  const { locale } = useI18n();
  const canManage = ['super_admin', 'admin'].includes(admin?.role);
  const [data, setData] = useState({ classes: [], sessions: [] });
  const [loading, setLoading] = useState(true);
  const [classForm, setClassForm] = useState(null);
  const [session, setSession] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState([]);

  const load = useCallback(() => classAPI.schedule(localISODate()).then((r) => setData(r.data.data)).catch(() => toast.error('Failed to load the schedule.')).finally(() => setLoading(false)), []);
  useEffect(() => { load(); }, [load]);

  const loadBookings = useCallback((s) => classAPI.bookings(s.class_id, s.date).then((r) => setBookings(r.data.data)), []);
  useEffect(() => { if (session) loadBookings(session); }, [session, loadBookings]);

  useEffect(() => {
    if (query.trim().length < 2) { setMatches([]); return undefined; }
    const h = setTimeout(() => customerAPI.getAll({ search: query.trim(), status: 'active' }).then((r) => setMatches((r.data.data || []).slice(0, 6))).catch(() => {}), 250);
    return () => clearTimeout(h);
  }, [query]);

  const act = async (fn, msg) => {
    try { await fn(); if (msg) toast.success(msg); return true; }
    catch (err) { toast.error(err.response?.data?.message || 'Request failed.'); return false; }
  };

  const refresh = async () => { await Promise.all([load(), session && loadBookings(session)]); };

  const days = WEEKDAYS.map((i) => { const d = new Date(); d.setDate(d.getDate() + i); return { date: localISODate(d), label: d }; });
  const set = (k) => (e) => setClassForm((f) => ({ ...f, [k]: e.target.value }));

  if (loading) return <div className="loading"><div className="spinner" /></div>;

  return (
    <div>
      <div className="page-header">
        <h1><CalendarDays size={20} /> Classes</h1>
        <p>Weekly timetable and bookings. Only active members can book.</p>
        {canManage && <div className="page-actions"><button className="btn btn-primary" onClick={() => setClassForm({ ...EMPTY })}><Plus size={15} /> Add class</button></div>}
      </div>

      {data.classes.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <CalendarDays size={32} style={{ opacity: 0.4 }} />
          <p className="muted" style={{ marginTop: 8 }}>No classes yet.{canManage ? ' Add your first class to build the timetable.' : ' Ask an admin to add classes.'}</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(150px, 1fr))', gap: '0.75rem', overflowX: 'auto' }}>
          {days.map(({ date, label }, idx) => {
            const sessions = data.sessions.filter((s) => s.date === date);
            return (
              <div key={date} className="card" style={{ padding: '0.7rem', background: idx === 0 ? 'var(--bg-hover)' : undefined }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>
                  {label.toLocaleDateString(locale, { weekday: 'short' })} <span className="muted">{label.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</span>
                </div>
                {sessions.length === 0 && <div className="muted" style={{ fontSize: 12 }}>—</div>}
                <div style={{ display: 'grid', gap: 6 }}>
                  {sessions.map((s) => {
                    const full = s.booked >= s.capacity;
                    return (
                      <button key={`${s.class_id}-${s.date}`} className="card" onClick={() => { setSession(s); setQuery(''); }}
                        style={{ textAlign: 'start', padding: '0.5rem 0.6rem', cursor: 'pointer', fontSize: 12 }}>
                        <div style={{ fontWeight: 600 }}>{s.start_time} · {s.name}</div>
                        {s.trainer && <div className="muted">{s.trainer}</div>}
                        <div style={{ color: full ? 'var(--danger, #c62839)' : 'inherit' }}><Users size={11} /> {s.booked}/{s.capacity}{full && ' · full'}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {classForm && (
        <div className="modal-overlay" onMouseDown={() => setClassForm(null)}>
          <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => classAPI.create({ ...classForm, weekday: Number(classForm.weekday), duration_min: Number(classForm.duration_min), capacity: Number(classForm.capacity) }), 'Class added.')) { setClassForm(null); load(); }
          }}>
            <div className="modal-header"><h2>Add class</h2>
              <button type="button" className="modal-close" onClick={() => setClassForm(null)} aria-label="Close"><X size={18} /></button></div>
            <div className="form-group"><label>Name</label><input required className="form-control" value={classForm.name} onChange={set('name')} autoFocus placeholder="e.g. Morning Yoga" /></div>
            <div className="form-group"><label>Trainer</label><input className="form-control" value={classForm.trainer} onChange={set('trainer')} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label>Day</label>
                <select className="form-control" value={classForm.weekday} onChange={set('weekday')}>
                  {WEEKDAYS.map((d) => <option key={d} value={d}>{new Date(2026, 0, 4 + d).toLocaleDateString(locale, { weekday: 'long' })}</option>)}
                </select></div>
              <div className="form-group"><label>Start time</label><input required type="time" className="form-control" value={classForm.start_time} onChange={set('start_time')} /></div>
              <div className="form-group"><label>Duration (min)</label><input type="number" min={10} max={300} className="form-control" value={classForm.duration_min} onChange={set('duration_min')} /></div>
              <div className="form-group"><label>Capacity</label><input type="number" min={1} max={500} className="form-control" value={classForm.capacity} onChange={set('capacity')} /></div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setClassForm(null)}>Cancel</button>
              <button className="btn btn-primary">Add class</button>
            </div>
          </form>
        </div>
      )}

      {session && (
        <div className="modal-overlay" onMouseDown={() => setSession(null)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{session.name} · {session.start_time}</h2>
              <button type="button" className="modal-close" onClick={() => setSession(null)} aria-label="Close"><X size={18} /></button>
            </div>
            <p className="muted" style={{ marginBottom: 12 }}>{new Date(`${session.date}T00:00`).toLocaleDateString(locale, { dateStyle: 'full' })} · {bookings.length}/{session.capacity} booked</p>

            <input className="form-control" placeholder="Add a member: name, code or phone" value={query} onChange={(e) => setQuery(e.target.value)} />
            {matches.length > 0 && (
              <div className="checkin-matches">
                {matches.map((m) => (
                  <button key={m.id} type="button" className="checkin-match"
                    onClick={async () => { if (await act(() => classAPI.book(session.class_id, { customer_id: m.id, session_date: session.date }), `${m.name} booked.`)) { setQuery(''); refresh(); } }}>
                    <b>{m.name}</b> <span className="muted">{m.customer_code}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="list" style={{ marginTop: 12 }}>
              {bookings.length === 0 && <p className="muted" style={{ fontSize: 13 }}>No bookings yet.</p>}
              {bookings.map((b) => (
                <div key={b.id} className="list-item">
                  <div className="list-main">
                    <span className="list-title">{b.name}</span>
                    <span className="list-meta">{b.customer_code}{b.status === 'attended' && ' · attended'}</span>
                  </div>
                  {b.status !== 'attended' && <button className="btn btn-ghost btn-icon" aria-label="Mark attended" onClick={async () => { await act(() => classAPI.attend(b.id)); refresh(); }}><Check size={15} /></button>}
                  <button className="btn btn-ghost btn-icon" aria-label="Cancel booking" onClick={async () => { await act(() => classAPI.cancelBooking(b.id)); refresh(); }}><Ban size={15} /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
