import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CreditCard, CheckCircle, Printer, Bell, AlertTriangle, Volume2,
  Filter, RefreshCw, Download, X, ExternalLink,
} from 'lucide-react';
import { feeAPI } from '../services/api';
import { ThermalPrintReceipt, PaidReceiptActions } from '../components/AlertsAndPrint';
import { useFeeAlerts } from '../context/FeeAlertContext';
import { SearchInput, SortSelect, LoadingSpinner, StatusBadge, formatCurrency, formatDate, EmptyState } from '../components/Shared';
import { currencySymbol } from '../utils/format';
import ReminderModal from '../components/ReminderModal';
import PayLinkModal from '../components/PayLinkModal';
import { paymentAPI } from '../services/api';
import { useI18n } from '../context/I18nContext';
import toast from 'react-hot-toast';

const DEFAULT_FILTERS = {
  search: '',
  statusGroup: 'pending',
  name: '',
  phone: '',
  cnic: '',
  customerCode: '',
  packageType: '',
  paymentMethod: '',
  customerStatus: '',
  dueDateFrom: '',
  dueDateTo: '',
  feeMonthFrom: '',
  feeMonthTo: '',
  amountMin: '',
  amountMax: '',
  sortBy: 'due_date_asc',
};

function buildFeeParams(filters, sync = false) {
  const parts = filters.sortBy.split('_');
  const sortOrder = parts.pop();
  const sortBy = parts.join('_');

  const params = {
    sync: sync ? 'true' : 'false',
    sortBy,
    sortOrder,
    search: filters.search || undefined,
    name: filters.name || undefined,
    phone: filters.phone || undefined,
    cnic: filters.cnic || undefined,
    customerCode: filters.customerCode || undefined,
    packageType: filters.packageType || undefined,
    paymentMethod: filters.paymentMethod || undefined,
    customerStatus: filters.customerStatus || undefined,
    dueDateFrom: filters.dueDateFrom || undefined,
    dueDateTo: filters.dueDateTo || undefined,
    feeMonthFrom: filters.feeMonthFrom || undefined,
    feeMonthTo: filters.feeMonthTo || undefined,
    amountMin: filters.amountMin || undefined,
    amountMax: filters.amountMax || undefined,
  };

  if (filters.statusGroup === 'pending') params.pending = 'true';
  else if (filters.statusGroup === 'pending_only') params.status = 'pending';
  else if (filters.statusGroup === 'overdue') params.status = 'overdue';
  else if (filters.statusGroup === 'paid') params.status = 'paid';

  return params;
}

function exportFeesCsv(fees) {
  const headers = ['Customer', 'Code', 'Phone', 'CNIC', 'Package', 'Fee Month', 'Amount', 'Due Date', 'Status', 'Paid Date', 'Paid Amount', 'Payment Method'];
  const rows = fees.map((f) => [
    f.name,
    f.customer_code,
    f.phone,
    f.cnic,
    f.package_type_name || '',
    f.fee_month ? new Date(f.fee_month).toISOString().slice(0, 10) : '',
    f.amount,
    f.due_date ? new Date(f.due_date).toISOString().slice(0, 10) : '',
    f.status,
    f.paid_date ? new Date(f.paid_date).toISOString().slice(0, 10) : '',
    f.paid_amount || '',
    f.payment_method || '',
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `fee-records-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function FeeManagement() {
  const navigate = useNavigate();
  const { dueToday, overdue, soundEnabled, toggleSound, stopSound, refreshAlerts } = useFeeAlerts();
  const [fees, setFees] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [payModal, setPayModal] = useState(null);
  const [reminderFee, setReminderFee] = useState(null);
  const [payFee, setPayFee] = useState(null);
  const [payEnabled, setPayEnabled] = useState(false);
  useEffect(() => { paymentAPI.status().then((r) => setPayEnabled(r.data.data.enabled)).catch(() => {}); }, []);
  const { t } = useI18n();
  const [payForm, setPayForm] = useState({
    payment_method: 'cash', paid_amount: '', notes: '', invoice_size: '4inch',
  });
  const [paying, setPaying] = useState(false);
  const [lastPaid, setLastPaid] = useState(null);
  const [alertTab, setAlertTab] = useState('due');
  const [initialSyncDone, setInitialSyncDone] = useState(false);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => setFilters(DEFAULT_FILTERS);

  const hasActiveFilters = filters.search || filters.name || filters.phone || filters.cnic
    || filters.customerCode || filters.packageType || filters.paymentMethod || filters.customerStatus
    || filters.dueDateFrom || filters.dueDateTo || filters.feeMonthFrom || filters.feeMonthTo
    || filters.amountMin || filters.amountMax;

  const fetchFees = useCallback(async (withSync = false) => {
    setLoading(true);
    try {
      const res = await feeAPI.getRecords(buildFeeParams(filters, withSync));
      setFees(res.data.data);
      setSummary(res.data.summary);
      if (withSync) setInitialSyncDone(true);
    } catch {
      toast.error('Failed to load fees');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchFees(!initialSyncDone);
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchFees, initialSyncDone]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await feeAPI.syncFees();
      await fetchFees(true);
      refreshAlerts(false);
      toast.success('Fee records synced');
    } catch {
      toast.error('Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const openPayModal = (fee) => {
    setPayModal(fee);
    setPayForm({
      payment_method: 'cash',
      paid_amount: fee.amount,
      notes: '',
      invoice_size: '4inch',
    });
  };

  const handlePay = async () => {
    setPaying(true);
    try {
      const res = await feeAPI.markPaid(payModal.id, payForm);
      toast.success('Payment recorded! Invoice generated.');
      setLastPaid({
        fee: res.data.data,
        customer: res.data.customer || {
          name: payModal.name,
          customer_code: payModal.customer_code,
          cnic: payModal.cnic,
          phone: payModal.phone,
        },
        invoicePath: res.data.invoicePath,
      });
      setPayModal(null);
      fetchFees(false);
      refreshAlerts(false);
    } catch {
      toast.error('Payment failed');
    } finally {
      setPaying(false);
    }
  };

  const alertList = alertTab === 'due' ? dueToday : overdue;

  return (
    <div className="page">
      <div className="page-header">
        <h1><CreditCard size={28} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />Fee Management</h1>
        <p>Search, filter, collect payments & print thermal receipts</p>
      </div>

      {/* Fee Alerts Panel */}
      <div className="card" style={{ marginBottom: '1.5rem', borderColor: (dueToday.length + overdue.length) > 0 ? 'var(--warning)' : undefined }}>
        <div className="card-header">
          <h3 className="card-title">
            <Bell size={18} style={{ display: 'inline', marginRight: 8, color: 'var(--warning)' }} />
            Fee Due Alerts ({dueToday.length + overdue.length})
          </h3>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-sm btn-secondary" onClick={toggleSound} title="Toggle alert sound">
              <Volume2 size={14} /> {soundEnabled ? 'Sound On' : 'Sound Off'}
            </button>
            <button className="btn btn-sm btn-secondary" onClick={stopSound} title="Mute alerts">Mute</button>
            <button className={`btn btn-sm ${alertTab === 'due' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setAlertTab('due')}>
              Due Today ({dueToday.length})
            </button>
            <button className={`btn btn-sm ${alertTab === 'overdue' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setAlertTab('overdue')}>
              Overdue ({overdue.length})
            </button>
          </div>
        </div>

        {alertList.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '1rem' }}>
            No {alertTab === 'due' ? 'fees due today' : 'overdue fees'} — all clear!
          </p>
        ) : (
          alertList.map((fee) => (
            <div key={fee.id} className={`alert-row ${alertTab === 'overdue' ? 'overdue pulse' : 'due-today'}`}>
              <AlertTriangle size={18} style={{ color: alertTab === 'overdue' ? 'var(--danger)' : 'var(--warning)', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <strong>{fee.name}</strong>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                  {fee.customer_code} · {fee.phone} · Due: {formatDate(fee.due_date)}
                </div>
              </div>
              <strong style={{ color: alertTab === 'overdue' ? 'var(--danger)' : 'var(--warning)', marginRight: '0.75rem' }}>
                {formatCurrency(fee.amount)}
              </strong>
              <button className="btn btn-secondary btn-sm" onClick={() => setReminderFee(fee)} style={{ marginInlineEnd: 6 }}>{t('ai.remind')}</button>
              {payEnabled && <button className="btn btn-secondary btn-sm" onClick={() => setPayFee(fee)} style={{ marginInlineEnd: 6 }}>Pay link</button>}
<button className="btn btn-success btn-sm" onClick={() => openPayModal(fee)}>Mark Paid</button>
            </div>
          ))
        )}
      </div>

      {lastPaid && (
        <div className="card" style={{ marginBottom: '1.5rem', borderColor: 'var(--success)' }}>
          <div className="card-header">
            <h3 className="card-title" style={{ color: 'var(--success)' }}>
              <CheckCircle size={18} style={{ display: 'inline', marginRight: 8 }} />
              Payment Successful — {lastPaid.customer.name}
            </h3>
            <button className="btn btn-sm btn-secondary" onClick={() => setLastPaid(null)}>Dismiss</button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            <a href={`/uploads/${lastPaid.invoicePath}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">View PDF Invoice</a>
            <ThermalPrintReceipt fee={lastPaid.fee} customer={lastPaid.customer} size="4inch" />
            <ThermalPrintReceipt fee={lastPaid.fee} customer={lastPaid.customer} size="2inch" />
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
              <Printer size={14} style={{ display: 'inline', marginRight: 4 }} />
              Print via USB, Bluetooth, LAN or wireless thermal printer
            </span>
          </div>
        </div>
      )}

      {/* Summary stats */}
      {summary && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-content">
              <h3>{summary.total}</h3>
              <p>Matching Records</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-content">
              <h3 style={{ color: 'var(--warning)' }}>{summary.pendingCount}</h3>
              <p>Pending</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-content">
              <h3 style={{ color: 'var(--danger)' }}>{summary.overdueCount}</h3>
              <p>Overdue</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-content">
              <h3>{formatCurrency(summary.outstandingTotal)}</h3>
              <p>Outstanding</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-content">
              <h3 style={{ color: 'var(--success)' }}>{formatCurrency(summary.collectedTotal)}</h3>
              <p>Collected (filtered)</p>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <SearchInput
            value={filters.search}
            onChange={(v) => updateFilter('search', v)}
            placeholder="Search name, phone, CNIC, code, package, amount, notes..."
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setShowFilters(!showFilters)}>
              <Filter size={16} /> {showFilters ? 'Hide Filters' : 'More Filters'}
            </button>
            {hasActiveFilters && (
              <button className="btn btn-secondary btn-sm" onClick={clearFilters}>
                <X size={16} /> Clear
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={handleSync} disabled={syncing}>
              <RefreshCw size={16} className={syncing ? 'spin-icon' : ''} /> {syncing ? 'Syncing...' : 'Sync Fees'}
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => exportFeesCsv(fees)} disabled={!fees.length}>
              <Download size={16} /> Export CSV
            </button>
          </div>
        </div>

        <div className="filters-bar">
          <div className="form-group">
            <label>Status</label>
            <select className="form-control" value={filters.statusGroup} onChange={(e) => updateFilter('statusGroup', e.target.value)}>
              <option value="pending">Pending & Overdue</option>
              <option value="pending_only">Pending Only</option>
              <option value="overdue">Overdue Only</option>
              <option value="paid">Paid</option>
              <option value="all">All Records</option>
            </select>
          </div>
          <SortSelect
            value={filters.sortBy}
            onChange={(v) => updateFilter('sortBy', v)}
            options={[
              { value: 'due_date_asc', label: 'Due Date (Earliest)' },
              { value: 'due_date_desc', label: 'Due Date (Latest)' },
              { value: 'fee_month_desc', label: 'Fee Month (Newest)' },
              { value: 'name_asc', label: 'Customer Name (A-Z)' },
              { value: 'amount_desc', label: 'Amount (High-Low)' },
              { value: 'paid_date_desc', label: 'Paid Date (Recent)' },
            ]}
          />
        </div>

        {showFilters && (
          <div className="filters-bar" style={{ marginBottom: '1rem', paddingTop: 0 }}>
            <div className="form-group">
              <label>Customer Name</label>
              <input className="form-control" value={filters.name} onChange={(e) => updateFilter('name', e.target.value)} placeholder="Like search..." />
            </div>
            <div className="form-group">
              <label>Phone</label>
              <input className="form-control" value={filters.phone} onChange={(e) => updateFilter('phone', e.target.value)} />
            </div>
            <div className="form-group">
              <label>CNIC</label>
              <input className="form-control" value={filters.cnic} onChange={(e) => updateFilter('cnic', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Customer Code</label>
              <input className="form-control" value={filters.customerCode} onChange={(e) => updateFilter('customerCode', e.target.value)} placeholder="SG26..." />
            </div>
            <div className="form-group">
              <label>Package</label>
              <input className="form-control" value={filters.packageType} onChange={(e) => updateFilter('packageType', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Payment Method</label>
              <select className="form-control" value={filters.paymentMethod} onChange={(e) => updateFilter('paymentMethod', e.target.value)}>
                <option value="">Any</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="form-group">
              <label>Member Status</label>
              <select className="form-control" value={filters.customerStatus} onChange={(e) => updateFilter('customerStatus', e.target.value)}>
                <option value="">Any</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="form-group">
              <label>Due From</label>
              <input type="date" className="form-control" value={filters.dueDateFrom} onChange={(e) => updateFilter('dueDateFrom', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Due To</label>
              <input type="date" className="form-control" value={filters.dueDateTo} onChange={(e) => updateFilter('dueDateTo', e.target.value)} />
            </div>
            <div className="form-group">
              <label>Fee Month From</label>
              <input type="month" className="form-control" value={filters.feeMonthFrom} onChange={(e) => updateFilter('feeMonthFrom', e.target.value ? `${e.target.value}-01` : '')} />
            </div>
            <div className="form-group">
              <label>Fee Month To</label>
              <input type="month" className="form-control" value={filters.feeMonthTo ? filters.feeMonthTo.slice(0, 7) : ''} onChange={(e) => updateFilter('feeMonthTo', e.target.value ? `${e.target.value}-01` : '')} />
            </div>
            <div className="form-group">
              <label>Min Amount</label>
              <input type="number" className="form-control" value={filters.amountMin} onChange={(e) => updateFilter('amountMin', e.target.value)} placeholder={currencySymbol()} />
            </div>
            <div className="form-group">
              <label>Max Amount</label>
              <input type="number" className="form-control" value={filters.amountMax} onChange={(e) => updateFilter('amountMax', e.target.value)} placeholder={currencySymbol()} />
            </div>
          </div>
        )}

        {!loading && summary && (
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            Showing {fees.length} of {summary.total} record{summary.total !== 1 ? 's' : ''}
            {filters.search && ` matching "${filters.search}"`}
          </p>
        )}

        {loading ? <LoadingSpinner /> : fees.length === 0 ? (
          <EmptyState message="No fee records match your search or filters." />
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Code</th>
                  <th>Phone / CNIC</th>
                  <th>Package</th>
                  <th>Fee Month</th>
                  <th>Amount</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {fees.map((fee) => (
                  <tr key={fee.id} className={fee.status === 'overdue' ? 'overdue-row' : fee.status === 'pending' ? 'pending-row' : ''}>
                    <td>
                      <strong>{fee.name}</strong>
                      <button
                        type="button"
                        className="btn-link-sm"
                        onClick={() => navigate(`/customers/${fee.customer_id}`)}
                        title="View customer"
                      >
                        <ExternalLink size={12} />
                      </button>
                    </td>
                    <td><code style={{ fontSize: '0.8125rem' }}>{fee.customer_code}</code></td>
                    <td>
                      <div>{fee.phone}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{fee.cnic}</div>
                    </td>
                    <td style={{ fontSize: '0.875rem' }}>{fee.package_type_name || '—'}</td>
                    <td>{formatDate(fee.fee_month)}</td>
                    <td><strong>{formatCurrency(fee.amount)}</strong></td>
                    <td style={{ color: fee.status === 'overdue' ? 'var(--danger)' : fee.status === 'pending' ? 'var(--warning)' : undefined }}>
                      {formatDate(fee.due_date)}
                    </td>
                    <td><StatusBadge status={fee.status} /></td>
                    <td style={{ fontSize: '0.8125rem' }}>
                      {fee.status === 'paid' ? (
                        <>
                          <div>{formatCurrency(fee.paid_amount || fee.amount)}</div>
                          <div style={{ color: 'var(--text-muted)' }}>{formatDate(fee.paid_date)} · {(fee.payment_method || 'cash').replace('_', ' ')}</div>
                        </>
                      ) : '—'}
                    </td>
                    <td>
                      {fee.status !== 'paid' ? (
                        <>
                          <button className="btn btn-secondary btn-sm" onClick={() => setReminderFee(fee)} style={{ marginInlineEnd: 6 }}>{t('ai.remind')}</button>
              {payEnabled && <button className="btn btn-secondary btn-sm" onClick={() => setPayFee(fee)} style={{ marginInlineEnd: 6 }}>Pay link</button>}
                          <button className="btn btn-success btn-sm" onClick={() => openPayModal(fee)}>Mark Paid</button>
                        </>
                      ) : (
                        <PaidReceiptActions fee={fee} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {reminderFee && <ReminderModal fee={reminderFee} onClose={() => setReminderFee(null)} />}
      {payFee && <PayLinkModal fee={payFee} onClose={() => setPayFee(null)} />}

      {payModal && (
        <div className="modal-overlay" onClick={() => setPayModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Record Payment & Generate Receipt</h2>
              <button className="modal-close" onClick={() => setPayModal(null)}>✕</button>
            </div>

            <p style={{ marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
              {payModal.name} ({payModal.customer_code}) — Fee due: {formatCurrency(payModal.amount)}
            </p>
            <p style={{ marginBottom: '1rem', fontSize: '0.8125rem' }}>
              <Link to={`/customers/${payModal.customer_id}`} style={{ color: 'var(--accent)' }}>View customer profile</Link>
              {' · '}Due: {formatDate(payModal.due_date)} · Month: {formatDate(payModal.fee_month)}
            </p>

            <div className="form-group">
              <label>Payment Method</label>
              <select className="form-control" value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="form-group">
              <label>Amount Paid ({currencySymbol()})</label>
              <input type="number" className="form-control" value={payForm.paid_amount} onChange={(e) => setPayForm({ ...payForm, paid_amount: e.target.value })} />
            </div>

            <div className="form-group">
              <label>Thermal Receipt Size</label>
              <select className="form-control" value={payForm.invoice_size} onChange={(e) => setPayForm({ ...payForm, invoice_size: e.target.value })}>
                <option value="4inch">4-inch Thermal Printer</option>
                <option value="2inch">2-inch Thermal Printer</option>
              </select>
            </div>

            <div className="form-group">
              <label>Notes</label>
              <textarea className="form-control" rows={2} value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setPayModal(null)}>Cancel</button>
              <button className="btn btn-success" onClick={handlePay} disabled={paying}>
                {paying ? 'Processing...' : 'Confirm Payment & Print Receipt'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        tr.overdue-row { background: rgba(239, 68, 68, 0.06) !important; }
        tr.pending-row { background: rgba(245, 158, 11, 0.04) !important; }
        .btn-link-sm {
          background: none;
          border: none;
          color: var(--text-muted);
          padding: 0 0.25rem;
          vertical-align: middle;
        }
        .btn-link-sm:hover { color: var(--accent); }
        .spin-icon { animation: spin 0.8s linear infinite; }
      `}</style>
    </div>
  );
}
