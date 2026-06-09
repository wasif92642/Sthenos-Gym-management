import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, UserPlus, AlertTriangle, Clock, DollarSign,
  TrendingUp, TrendingDown, Bell, CreditCard, LayoutDashboard,
  ArrowUpRight, Minus, RefreshCw, Package, Receipt,
} from 'lucide-react';
import { feeAPI } from '../services/api';
import { useFeeAlerts } from '../context/FeeAlertContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LoadingSpinner, formatCurrency, formatDate } from '../components/Shared';
import toast from 'react-hot-toast';
import './Dashboard.css';

function formatMonthLabel(ym) {
  if (!ym) return '';
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-PK', { month: 'short' });
}

function formatShortCurrency(amount) {
  const n = Number(amount) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(0)}K`;
  return String(Math.round(n));
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { dueToday, overdue } = useFeeAlerts();
  const { admin } = useAuth();
  const { theme } = useTheme();

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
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
    const interval = setInterval(() => fetchDashboard(true), 120000);
    return () => clearInterval(interval);
  }, [fetchDashboard]);

  const chartData = useMemo(() => {
    if (!stats?.monthlyTrend?.length) return [];
    const max = Math.max(...stats.monthlyTrend.map((m) => Number(m.total)), 1);
    return stats.monthlyTrend.map((m) => ({
      month: m.month,
      label: formatMonthLabel(m.month),
      total: Number(m.total),
      count: Number(m.payment_count),
      heightPct: Math.max(8, (Number(m.total) / max) * 100),
    }));
  }, [stats]);

  const maxPackageMembers = useMemo(() => {
    if (!stats?.packageBreakdown?.length) return 1;
    return Math.max(...stats.packageBreakdown.map((p) => Number(p.member_count)), 1);
  }, [stats]);

  if (loading) return <div className="page"><LoadingSpinner /></div>;
  if (!stats) return null;

  const gymName = theme?.gym_name || 'STHENOS GYM';
  const greeting = admin?.fullName || admin?.username || 'Admin';
  const todayStr = new Date().toLocaleDateString('en-PK', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  const revenueChange = stats.revenueChangePercent ?? 0;
  const alertTotal = dueToday.length + overdue.length;

  const statCards = [
    {
      to: '/active-customers',
      icon: Users,
      color: 'green',
      value: stats.activeCustomers,
      label: 'Active Members',
      sub: `${stats.inactiveCustomers} inactive · ${stats.suspendedCustomers || 0} suspended`,
    },
    {
      to: '/register',
      icon: UserPlus,
      color: 'blue',
      value: stats.newRegistrationsThisMonth,
      label: 'New This Month',
      sub: 'Registrations',
    },
    {
      to: '/fees',
      icon: Clock,
      color: 'yellow',
      value: stats.pendingFees.count,
      label: 'Pending Fees',
      sub: formatCurrency(stats.pendingFees.total),
    },
    {
      to: '/fees',
      icon: AlertTriangle,
      color: 'red',
      value: stats.overdueFees.count,
      label: 'Overdue Fees',
      sub: formatCurrency(stats.overdueFees.total),
    },
    {
      to: '/fees?status=paid',
      icon: DollarSign,
      color: 'green',
      value: stats.paidThisMonth.count,
      label: 'Payments This Month',
      sub: formatCurrency(stats.paidThisMonth.total),
    },
    {
      to: '/customers',
      icon: TrendingUp,
      color: 'blue',
      value: stats.totalCustomers ?? (stats.activeCustomers + stats.inactiveCustomers),
      label: 'Total Customers',
      sub: 'All time registrations',
    },
  ];

  return (
    <div className="page dashboard-page">
      <section className="dashboard-hero">
        <div className="dashboard-hero-text">
          <h1>{gymName}</h1>
          <p>Welcome back, {greeting} — here&apos;s your gym at a glance.</p>
          <div className="dashboard-hero-meta">{todayStr}</div>
        </div>
        <div className="dashboard-quick-actions">
          <Link to="/register" className="btn btn-primary btn-sm">
            <UserPlus size={16} /> Register Member
          </Link>
          <Link to="/fees" className="btn btn-secondary btn-sm">
            <CreditCard size={16} /> Collect Fee
          </Link>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fetchDashboard(true)}
            disabled={refreshing}
          >
            <RefreshCw size={16} className={refreshing ? 'spin-icon' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </section>

      {alertTotal > 0 && (
        <div
          className="card"
          style={{
            marginBottom: '1.5rem',
            borderColor: overdue.length ? 'var(--danger)' : 'var(--warning)',
            background: overdue.length
              ? 'linear-gradient(90deg, rgba(239,68,68,0.08), transparent)'
              : 'linear-gradient(90deg, rgba(245,158,11,0.08), transparent)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem', justifyContent: 'space-between' }}>
            <div>
              <strong style={{ fontSize: '1rem' }}>
                <Bell size={18} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />
                {alertTotal} fee alert{alertTotal !== 1 ? 's' : ''} need attention
              </strong>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
                {dueToday.length} due today · {overdue.length} overdue · {formatCurrency(stats.outstandingTotal)} outstanding
              </p>
            </div>
            <Link to="/fees" className="btn btn-primary btn-sm">
              Review & Collect <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      )}

      <div className="stats-grid">
        {statCards.map(({ to, icon: Icon, color, value, label, sub }) => (
          <Link key={label} to={to} className="dashboard-stat-link">
            <div className="stat-card">
              <div className={`stat-icon ${color}`}>
                <Icon size={24} />
              </div>
              <div className="stat-content">
                <h3>{value}</h3>
                <p>{label}</p>
                {sub && <div className="sub">{sub}</div>}
              </div>
            </div>
          </Link>
        ))}
      </div>

      <div className="dashboard-highlight-grid">
        <div className="card revenue-panel">
          <div className="revenue-panel-header">
            <div>
              <h2 className="card-title" style={{ marginBottom: '0.5rem' }}>
                <DollarSign size={18} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />
                Monthly Collections
              </h2>
              <div className="revenue-main-value">{formatCurrency(stats.paidThisMonth.total)}</div>
              <div className={`revenue-change ${revenueChange > 0 ? 'up' : revenueChange < 0 ? 'down' : 'neutral'}`}>
                {revenueChange > 0 ? <TrendingUp size={14} /> : revenueChange < 0 ? <TrendingDown size={14} /> : <Minus size={14} />}
                {revenueChange > 0 ? '+' : ''}{revenueChange}% vs last month
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
              <div>{stats.paidThisMonth.count} payments</div>
              <div>Last month: {formatCurrency(stats.paidLastMonth?.total || 0)}</div>
            </div>
          </div>

          {chartData.length > 0 ? (
            <div className="revenue-bars">
              {chartData.map((bar) => (
                <div key={bar.month} className="revenue-bar-col" title={`${bar.label}: ${formatCurrency(bar.total)} (${bar.count} payments)`}>
                  <div className="revenue-bar-value">{formatShortCurrency(bar.total)}</div>
                  <div className="revenue-bar-track">
                    <div className="revenue-bar-fill" style={{ height: `${bar.heightPct}%` }} />
                  </div>
                  <div className="revenue-bar-label">{bar.label}</div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>No payment data yet for trend chart</p>
          )}
        </div>

        <div className="card fee-health-panel">
          <h2 className="card-title" style={{ marginBottom: '1rem' }}>
            <LayoutDashboard size={18} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />
            Fee Health
          </h2>
          <div className="fee-health-ring-wrap">
            <div className="fee-health-ring" style={{ '--pct': stats.collectionRate ?? 0 }}>
              <div className="fee-health-ring-inner">{stats.collectionRate ?? 0}%</div>
            </div>
            <div className="fee-health-stats">
              <div className="fee-health-row collected">
                <span>Collected this month</span>
                <span>{formatCurrency(stats.paidThisMonth.total)}</span>
              </div>
              <div className="fee-health-row outstanding">
                <span>Outstanding (pending + overdue)</span>
                <span>{formatCurrency(stats.outstandingTotal)}</span>
              </div>
              <div className="fee-health-row today">
                <span>Collected today</span>
                <span>{formatCurrency(stats.collectedToday?.total || 0)}</span>
              </div>
            </div>
          </div>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            Collection rate = this month&apos;s payments vs total billed + outstanding workload.
          </p>
        </div>
      </div>

      <div className="dashboard-two-col">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Package size={18} style={{ display: 'inline', marginRight: 8 }} />
              Active Members by Package
            </h2>
            <Link to="/settings" className="btn btn-sm btn-secondary">Packages</Link>
          </div>
          {stats.packageBreakdown?.length ? (
            <div className="package-list">
              {stats.packageBreakdown.map((pkg) => {
                const pct = (Number(pkg.member_count) / maxPackageMembers) * 100;
                return (
                  <div key={pkg.package_name} className="package-row">
                    <div className="package-row-header">
                      <strong>{pkg.package_name}</strong>
                      <span>{pkg.member_count} members · {formatCurrency(pkg.monthly_revenue)}/mo</span>
                    </div>
                    <div className="package-bar-track">
                      <div className="package-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1.5rem' }}>No active members yet</p>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Receipt size={18} style={{ display: 'inline', marginRight: 8 }} />
              Recent Payments
            </h2>
            <Link to="/fees?status=paid" className="btn btn-sm btn-secondary">View All</Link>
          </div>
          {stats.recentPayments?.length ? (
            <div className="activity-list">
              {stats.recentPayments.map((p) => (
                <Link key={p.id} to={`/customers/${p.customer_id}`} className="activity-item">
                  <div className="activity-icon payment">
                    <DollarSign size={16} />
                  </div>
                  <div className="activity-body">
                    <strong>{p.name}</strong>
                    <span>{p.customer_code} · {formatDate(p.paid_date)} · {(p.payment_method || 'cash').replace('_', ' ')}</span>
                  </div>
                  <span className="activity-amount" style={{ color: 'var(--success)' }}>
                    {formatCurrency(p.paid_amount || p.amount)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1.5rem' }}>No payments recorded yet</p>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <UserPlus size={18} style={{ display: 'inline', marginRight: 8 }} />
              Recent Registrations
            </h2>
            <Link to="/customers" className="btn btn-sm btn-secondary">View All</Link>
          </div>
          {stats.recentRegistrations?.length ? (
            <div className="activity-list">
              {stats.recentRegistrations.map((c) => (
                <Link key={c.id} to={`/customers/${c.id}`} className="activity-item">
                  <div className="activity-icon register">
                    <Users size={16} />
                  </div>
                  <div className="activity-body">
                    <strong>{c.name}</strong>
                    <span>{c.customer_code} · {c.package_type_name || 'No package'} · {formatDate(c.registration_date)}</span>
                  </div>
                  <span className="activity-amount">{formatCurrency(c.monthly_fee)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1.5rem' }}>No registrations yet</p>
          )}
        </div>
      </div>

      <div className="dashboard-alert-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Bell size={18} style={{ display: 'inline', marginRight: 8 }} />
              Due Today
              <span className="alert-summary-badge warning" style={{ marginLeft: 8 }}>{dueToday.length}</span>
            </h2>
            <Link to="/fees" className="btn btn-sm btn-secondary">Manage</Link>
          </div>
          {dueToday.length ? dueToday.slice(0, 6).map((fee) => (
            <div key={fee.id} className="alert-row due-today pulse">
              <div style={{ flex: 1 }}>
                <strong>{fee.name}</strong>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                  {fee.customer_code} · {fee.phone}
                </div>
              </div>
              <strong style={{ color: 'var(--warning)', marginRight: '0.5rem' }}>{formatCurrency(fee.amount)}</strong>
              <Link to="/fees" className="btn btn-success btn-sm">Pay</Link>
            </div>
          )) : (
            <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1.5rem' }}>No fees due today — great job!</p>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <AlertTriangle size={18} style={{ display: 'inline', marginRight: 8, color: 'var(--danger)' }} />
              Overdue
              <span className="alert-summary-badge danger" style={{ marginLeft: 8 }}>{overdue.length}</span>
            </h2>
            <Link to="/fees" className="btn btn-sm btn-secondary">Manage</Link>
          </div>
          {overdue.length ? overdue.slice(0, 6).map((fee) => (
            <div key={fee.id} className="alert-row overdue">
              <div style={{ flex: 1 }}>
                <strong>{fee.name}</strong>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                  {fee.customer_code} · Since {formatDate(fee.due_date)}
                </div>
              </div>
              <strong style={{ color: 'var(--danger)', marginRight: '0.5rem' }}>{formatCurrency(fee.amount)}</strong>
              <Link to="/fees" className="btn btn-success btn-sm">Pay</Link>
            </div>
          )) : (
            <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1.5rem' }}>No overdue fees</p>
          )}
        </div>
      </div>

      <p className="dashboard-refresh-note">Dashboard auto-refreshes every 2 minutes · Last loaded {new Date().toLocaleTimeString()}</p>

      <style>{`.spin-icon { animation: spin 0.8s linear infinite; }`}</style>
    </div>
  );
}
