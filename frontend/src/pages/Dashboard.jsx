import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, UserPlus, AlertTriangle, Clock, Banknote, TrendingUp, TrendingDown, Minus,
  CreditCard, RefreshCw, ArrowUpRight, UserCheck,
} from 'lucide-react';
import { feeAPI } from '../services/api';
import { useFeeAlerts } from '../context/FeeAlertContext';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { LoadingSpinner, formatCurrency, formatDate } from '../components/Shared';
import { BarChart, ShareBars } from '../components/Charts';
import AIInsights from '../components/AIInsights';
import { formatMoney, getFormatConfig } from '../utils/format';
import toast from 'react-hot-toast';

function monthLabel(ym) {
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(getFormatConfig().locale, { month: 'short' });
}

function Ring({ pct }) {
  const r = 38; const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <svg width="104" height="104" viewBox="0 0 104 104" role="img" aria-label={`${v}%`}>
      <circle cx="52" cy="52" r={r} fill="none" stroke="var(--bg-sunken)" strokeWidth="9" />
      {v > 0 && (
        <circle
          cx="52" cy="52" r={r} fill="none" stroke="var(--accent)" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 52 52)"
        />
      )}
      <text x="52" y="57" textAnchor="middle" style={{ fontSize: 20, fontWeight: 650, fill: 'var(--text-primary)' }}>{v}%</text>
    </svg>
  );
}

function Empty({ children }) {
  return <p className="muted" style={{ textAlign: 'center', padding: '1.5rem 0' }}>{children}</p>;
}

function greetingKey() {
  const h = new Date().getHours();
  return h < 12 ? 'dash.morning' : h < 18 ? 'dash.afternoon' : 'dash.evening';
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { dueToday, overdue } = useFeeAlerts();
  const { admin } = useAuth();
  const { t } = useI18n();

  const fetchDashboard = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true); else setLoading(true);
    try {
      const res = await feeAPI.getDashboard();
      setStats(res.data.data);
    } catch {
      if (!silent) toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    const id = setInterval(() => fetchDashboard(true), 120000);
    return () => clearInterval(id);
  }, [fetchDashboard]);

  const chartData = useMemo(
    () => (stats?.monthlyTrend || []).map((m) => ({ label: monthLabel(m.month), total: Number(m.total) })),
    [stats]
  );

  if (loading) return <div className="page"><LoadingSpinner /></div>;
  if (!stats) return null;

  const name = (admin?.fullName || admin?.full_name || admin?.username || '').split(' ')[0];
  const today = new Date().toLocaleDateString(getFormatConfig().locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const change = stats.revenueChangePercent ?? 0;
  const alertTotal = dueToday.length + overdue.length;
  const DeltaIcon = change > 0 ? TrendingUp : change < 0 ? TrendingDown : Minus;

  const kpis = [
    { to: '/active-customers', icon: Users, label: t('dash.kpi.active'), value: stats.activeCustomers, sub: `${stats.inactiveCustomers} ${t('dash.inactive')} · ${stats.suspendedCustomers || 0} ${t('dash.suspended')}` },
    { to: '/register', icon: UserPlus, label: t('dash.kpi.new'), value: stats.newRegistrationsThisMonth, sub: t('dash.kpi.newSub') },
    { to: '/fees', icon: Clock, label: t('dash.kpi.pending'), value: stats.pendingFees.count, sub: formatCurrency(stats.pendingFees.total), tone: 'warning' },
    { to: '/fees', icon: AlertTriangle, label: t('dash.kpi.overdue'), value: stats.overdueFees.count, sub: formatCurrency(stats.overdueFees.total), tone: stats.overdueFees.count ? 'danger' : undefined },
    { to: '/fees?status=paid', icon: Banknote, label: t('dash.kpi.paid'), value: formatCurrency(stats.paidThisMonth.total), sub: `${stats.paidThisMonth.count} ${t('dash.payments')}`, tone: 'success' },
    { to: '/customers', icon: UserCheck, label: t('dash.kpi.total'), value: stats.totalCustomers ?? stats.activeCustomers + stats.inactiveCustomers, sub: t('dash.kpi.totalSub') },
  ];

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>{t(greetingKey())}, {name}</h1>
          <p>{today}</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={() => fetchDashboard(true)} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'spin-icon' : ''} /> {t('common.refresh')}
          </button>
          <Link to="/fees" className="btn btn-secondary"><CreditCard size={15} /> {t('dash.collect')}</Link>
          <Link to="/register" className="btn btn-primary"><UserPlus size={15} /> {t('dash.register')}</Link>
        </div>
      </div>

      {alertTotal > 0 && (
        <Link to="/fees" className={`strip ${overdue.length ? 'danger' : 'warning'}`}>
          <AlertTriangle size={16} />
          <span>
            <strong>{t('dash.alerts.title', { n: alertTotal })}</strong>
            {' — '}{dueToday.length} {t('dash.alerts.dueToday')}, {overdue.length} {t('dash.alerts.overdue')}, {formatCurrency(stats.outstandingTotal)} {t('dash.alerts.outstanding')}
          </span>
          <span className="strip-cta">{t('dash.alerts.cta')} <ArrowUpRight size={14} /></span>
        </Link>
      )}

      <div className="kpi-grid kpi-grid-6">
        {kpis.map(({ to, icon: Icon, label, value, sub, tone }) => (
          <Link key={label} to={to} className={`kpi ${tone ? `tone-${tone}` : ''}`}>
            <div className="kpi-label"><Icon size={14} /> {label}</div>
            <div className="kpi-value">{value}</div>
            <div className="kpi-sub">{sub}</div>
          </Link>
        ))}
      </div>

      <div className="dash-row dash-row-main">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{t('dash.collections')}</h2>
              <div className="row" style={{ marginTop: 6, gap: '0.75rem' }}>
                <span className="big-number">{formatCurrency(stats.paidThisMonth.total)}</span>
                <span className={`delta ${change > 0 ? 'up' : change < 0 ? 'down' : 'flat'}`}>
                  <DeltaIcon size={14} /> {change > 0 ? '+' : ''}{change}% {t('dash.vsLast')}
                </span>
              </div>
            </div>
            <span className="muted">{t('dash.lastMonth')}: {formatCurrency(stats.paidLastMonth?.total || 0)}</span>
          </div>
          {chartData.length ? (
            <BarChart
              data={chartData}
              series={[{ key: 'total', className: 'bar-single', label: t('dash.collections') }]}
              format={(n) => formatMoney(n, { compact: true })}
              ariaLabel={t('dash.collections')}
              height={210}
            />
          ) : <Empty>{t('dash.noTrend')}</Empty>}
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title">{t('dash.health')}</h2></div>
          <div className="row" style={{ gap: '1.25rem', flexWrap: 'nowrap' }}>
            <Ring pct={stats.collectionRate} />
            <dl className="defs">
              <div><dt>{t('dash.health.collected')}</dt><dd>{formatCurrency(stats.paidThisMonth.total)}</dd></div>
              <div><dt>{t('dash.health.outstanding')}</dt><dd>{formatCurrency(stats.outstandingTotal)}</dd></div>
              <div><dt>{t('dash.health.today')}</dt><dd>{formatCurrency(stats.collectedToday?.total || 0)}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      <AIInsights />

      <div className="dash-row dash-row-3">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dash.packages')}</h2>
            <Link to="/settings" className="btn-link-sm">{t('common.manage')}</Link>
          </div>
          {stats.packageBreakdown?.length ? (
            <ShareBars
              rows={stats.packageBreakdown.map((p) => ({
                label: p.package_name,
                value: Number(p.member_count),
                caption: `${p.member_count} · ${formatCurrency(p.monthly_revenue)}`,
              }))}
            />
          ) : <Empty>{t('dash.noMembers')}</Empty>}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dash.recentPayments')}</h2>
            <Link to="/fees?status=paid" className="btn-link-sm">{t('common.viewAll')}</Link>
          </div>
          {stats.recentPayments?.length ? (
            <div className="list">
              {stats.recentPayments.map((p) => (
                <Link key={p.id} to={`/customers/${p.customer_id}`} className="list-item">
                  <div className="list-main">
                    <span className="list-title">{p.name}</span>
                    <span className="list-meta">{formatDate(p.paid_date)} · {(p.payment_method || 'cash').replace('_', ' ')}</span>
                  </div>
                  <span className="list-value" style={{ color: 'var(--success)' }}>{formatCurrency(p.paid_amount || p.amount)}</span>
                </Link>
              ))}
            </div>
          ) : <Empty>{t('dash.noPayments')}</Empty>}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('dash.recentSignups')}</h2>
            <Link to="/customers" className="btn-link-sm">{t('common.viewAll')}</Link>
          </div>
          {stats.recentRegistrations?.length ? (
            <div className="list">
              {stats.recentRegistrations.map((c) => (
                <Link key={c.id} to={`/customers/${c.id}`} className="list-item">
                  <div className="list-main">
                    <span className="list-title">{c.name}</span>
                    <span className="list-meta">{c.package_type_name || '—'} · {formatDate(c.registration_date)}</span>
                  </div>
                  <span className="list-value">{formatCurrency(c.monthly_fee)}</span>
                </Link>
              ))}
            </div>
          ) : <Empty>{t('dash.noSignups')}</Empty>}
        </div>
      </div>

      <div className="dash-row dash-row-2">
        {[
          { key: 'due', title: t('dash.dueToday'), list: dueToday, tone: 'warning', empty: t('dash.noneDue'), meta: (f) => f.phone },
          { key: 'over', title: t('dash.overdue'), list: overdue, tone: 'danger', empty: t('dash.noneOverdue'), meta: (f) => `${t('dash.since')} ${formatDate(f.due_date)}` },
        ].map(({ key, title, list, tone, empty, meta }) => (
          <div className="card" key={key}>
            <div className="card-header">
              <h2 className="card-title">{title} <span className={`pill-count ${list.length ? tone : ''}`}>{list.length}</span></h2>
              <Link to="/fees" className="btn-link-sm">{t('common.manage')}</Link>
            </div>
            {list.length ? (
              <div className="list">
                {list.slice(0, 6).map((fee) => (
                  <div key={fee.id} className="list-item">
                    <div className="list-main">
                      <span className="list-title">{fee.name}</span>
                      <span className="list-meta">{fee.customer_code} · {meta(fee)}</span>
                    </div>
                    <span className="list-value" style={{ color: `var(--${tone})` }}>{formatCurrency(fee.amount)}</span>
                    <Link to="/fees" className="btn btn-secondary btn-sm">{t('dash.collectShort')}</Link>
                  </div>
                ))}
              </div>
            ) : <Empty>{empty}</Empty>}
          </div>
        ))}
      </div>
    </div>
  );
}
