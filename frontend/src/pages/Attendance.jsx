import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, LogOut, CalendarCheck, AlertTriangle, CheckCircle2, Users } from 'lucide-react';
import { attendanceAPI, customerAPI } from '../services/api';
import { CustomerAvatar, LoadingSpinner, EmptyState, formatCurrency } from '../components/Shared';
import { BarChart } from '../components/Charts';
import { useI18n } from '../context/I18nContext';
import { formatTime, formatDateLocal, localISODate } from '../utils/format';
import toast from 'react-hot-toast';

export default function Attendance() {
  const { t } = useI18n();
  const [date, setDate] = useState(localISODate());
  const [log, setLog] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [matches, setMatches] = useState([]);
  const inputRef = useRef(null);
  const isToday = date === localISODate();

  const load = useCallback(async () => {
    try {
      const [l, s] = await Promise.all([attendanceAPI.list({ date }), attendanceAPI.stats()]);
      setLog(l.data.data);
      setStats(s.data.data);
    } catch {
      toast.error(t('att.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [date, t]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { inputRef.current?.focus(); }, [loading]);

  // Live suggestions while typing a name.
  useEffect(() => {
    const q = code.trim();
    if (q.length < 2) { setMatches([]); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      customerAPI.getAll({ search: q, status: 'active' })
        .then((res) => { if (alive) setMatches((res.data.data || []).slice(0, 5)); })
        .catch(() => {});
    }, 180);
    return () => { alive = false; clearTimeout(timer); };
  }, [code]);

  const checkIn = async (payload) => {
    setBusy(true);
    setResult(null);
    try {
      const res = await attendanceAPI.checkIn(payload);
      setResult({ ok: true, ...res.data.data });
      setCode('');
      setMatches([]);
      if (!isToday) setDate(localISODate()); else load();
    } catch (err) {
      setResult({ ok: false, message: err.response?.data?.message || t('att.checkInFailed') });
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (code.trim()) checkIn({ code: code.trim() });
  };

  const checkOut = async (id) => {
    try { await attendanceAPI.checkOut(id); load(); } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
  };

  if (loading) return <div className="page"><LoadingSpinner /></div>;

  const avg = Math.round(stats.trend.reduce((s, d) => s + d.visits, 0) / stats.trend.length);
  const trend = stats.trend.map((d) => ({
    label: formatDateLocal(`${d.day}T12:00:00`, { day: 'numeric', month: 'short' }),
    visits: d.visits,
  }));
  const hourMap = Object.fromEntries(stats.hours.map((h) => [h.hour, h.visits]));
  const hours = Array.from({ length: 18 }, (_, i) => i + 5).map((h) => ({ label: String(h), visits: hourMap[h] || 0 }));

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1><CalendarCheck size={22} /> {t('nav.attendance')}</h1>
          <p>{t('att.subtitle')}</p>
        </div>
      </div>

      <div className="card checkin-card">
        <form onSubmit={submit} className="checkin-form">
          <div className="checkin-field">
            <LogIn size={18} />
            <input
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('att.placeholder')}
              autoComplete="off"
              aria-label={t('att.placeholder')}
            />
          </div>
          <button className="btn btn-primary" disabled={busy || !code.trim()}>{t('att.checkIn')}</button>
        </form>

        {matches.length > 0 && (
          <div className="checkin-matches">
            {matches.map((m) => (
              <button key={m.id} type="button" className="checkin-match" onClick={() => checkIn({ customer_id: m.id })}>
                <CustomerAvatar customer={m} size={30} />
                <span className="list-main">
                  <span className="list-title">{m.name}</span>
                  <span className="list-meta">{m.customer_code} · {m.phone}</span>
                </span>
                <LogIn size={15} className="muted" />
              </button>
            ))}
          </div>
        )}

        {result && (
          <div className={`ai-banner ${result.ok ? (result.overdueCount ? '' : 'ok') : 'err'}`} style={{ marginTop: '1rem', marginBottom: 0 }} role="status">
            {result.ok && !result.overdueCount ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>
              {result.ok ? (
                <>
                  <strong>{result.member.name}</strong> {t('att.checkedIn')}
                  {result.overdueCount > 0 && (
                    <> — {t('att.owes', { n: result.overdueCount, amount: formatCurrency(result.overdueTotal) })}{' '}
                      <Link to={`/customers/${result.member.id}`} style={{ textDecoration: 'underline' }}>{t('att.view')}</Link>
                    </>
                  )}
                </>
              ) : result.message}
            </span>
          </div>
        )}
      </div>

      <div className="kpi-grid" style={{ marginTop: '1.25rem' }}>
        <div className="kpi">
          <div className="kpi-label"><Users size={14} /> {t('att.inside')}</div>
          <div className="kpi-value">{stats.today.inside}</div>
          <div className="kpi-sub">{t('att.insideSub')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label"><LogIn size={14} /> {t('att.today')}</div>
          <div className="kpi-value">{stats.today.visits}</div>
          <div className="kpi-sub">{t('att.todaySub')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label"><CalendarCheck size={14} /> {t('att.avg')}</div>
          <div className="kpi-value">{avg}</div>
          <div className="kpi-sub">{t('att.avgSub')}</div>
        </div>
      </div>

      <div className="grid-2 mb-1">
        <div className="card">
          <div className="card-header"><h2 className="card-title">{t('att.trend')}</h2></div>
          <BarChart data={trend} series={[{ key: 'visits', className: 'bar-single', label: t('att.today') }]} ariaLabel={t('att.trend')} height={190} />
        </div>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('att.peak')}</h2>
            <span className="card-sub">{t('att.peakSub')}</span>
          </div>
          {stats.hours.length > 0
            ? <BarChart data={hours} series={[{ key: 'visits', className: 'bar-single', label: t('att.today') }]} ariaLabel={t('att.peak')} height={190} />
            : <EmptyState message={t('att.noHistory')} />}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            {isToday ? t('att.logToday') : t('att.logFor', { date: formatDateLocal(`${date}T12:00:00`) })}
            {' '}<span className="pill-count">{log.length}</span>
          </h2>
          <input
            type="date"
            className="form-control"
            style={{ width: 160 }}
            value={date}
            max={localISODate()}
            onChange={(e) => setDate(e.target.value || localISODate())}
            aria-label={t('att.date')}
          />
        </div>
        {log.length === 0 ? <EmptyState icon={CalendarCheck} message={t('att.empty')} /> : (
          <div className="table-container">
            <table>
              <thead>
                <tr><th>{t('common.member')}</th><th>{t('att.in')}</th><th>{t('att.out')}</th><th>{t('att.duration')}</th><th /></tr>
              </thead>
              <tbody>
                {log.map((r) => {
                  const mins = r.check_out ? Math.round((new Date(r.check_out) - new Date(r.check_in)) / 60000) : null;
                  return (
                    <tr key={r.id}>
                      <td>
                        <Link to={`/customers/${r.customer_id}`} className="row" style={{ gap: '0.65rem', flexWrap: 'nowrap' }}>
                          <CustomerAvatar customer={r} size={30} />
                          <span className="list-main">
                            <span className="list-title">{r.name}</span>
                            <span className="list-meta">{r.customer_code}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="num">{formatTime(r.check_in)}</td>
                      <td className="num">{r.check_out ? formatTime(r.check_out) : <span className="badge badge-active">{t('att.inGym')}</span>}</td>
                      <td className="num">{mins === null ? '—' : mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`}</td>
                      <td style={{ textAlign: 'end' }}>
                        {!r.check_out && (
                          <button className="btn btn-secondary btn-sm" onClick={() => checkOut(r.id)}>
                            <LogOut size={14} /> {t('att.checkOut')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
