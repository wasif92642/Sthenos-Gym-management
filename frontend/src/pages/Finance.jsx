import { useCallback, useEffect, useState } from 'react';
import { Wallet, Plus, Trash2, Download, X } from 'lucide-react';
import { expenseAPI } from '../services/api';
import { LoadingSpinner, EmptyState, formatCurrency, formatDate } from '../components/Shared';
import { BarChart, ShareBars } from '../components/Charts';
import { useI18n } from '../context/I18nContext';
import { formatMoney, getFormatConfig, localISODate, currencySymbol } from '../utils/format';
import { downloadCSV } from '../utils/csv';
import toast from 'react-hot-toast';

const CATEGORIES = ['rent', 'salaries', 'utilities', 'equipment', 'maintenance', 'marketing', 'supplies', 'other'];
const METHODS = ['cash', 'card', 'bank_transfer', 'other'];

function monthLabel(ym) {
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString(getFormatConfig().locale, { month: 'short' });
}

export default function Finance() {
  const { t } = useI18n();
  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    category: 'rent', description: '', amount: '', expense_date: localISODate(), payment_method: 'cash',
  });

  const load = useCallback(async () => {
    try {
      const [s, e] = await Promise.all([expenseAPI.summary(), expenseAPI.list({ category: category || undefined })]);
      setSummary(s.data.data);
      setExpenses(e.data.data);
    } catch (err) {
      toast.error(err.response?.data?.message || t('fin.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [category, t]);

  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await expenseAPI.create(form);
      toast.success(t('fin.saved'));
      setShowForm(false);
      setForm({ ...form, description: '', amount: '' });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm(t('fin.confirmDelete'))) return;
    try { await expenseAPI.remove(id); load(); } catch { toast.error('Failed to delete'); }
  };

  if (loading) return <div className="page"><LoadingSpinner /></div>;
  if (!summary) return null;

  const cur = summary.months[summary.months.length - 1];
  const prev = summary.months[summary.months.length - 2];
  const margin = cur.income ? Math.round((cur.net / cur.income) * 100) : 0;
  const chart = summary.months.map((m) => ({ label: monthLabel(m.month), income: m.income, expenses: m.expenses }));
  const catLabel = (c) => t(`fin.cat.${c}`);

  const exportPnl = () => downloadCSV('profit-and-loss.csv', [
    ['Month', 'Income', 'Expenses', 'Net'],
    ...summary.months.map((m) => [m.month, m.income, m.expenses, m.net]),
  ]);
  const exportExpenses = () => downloadCSV('expenses.csv', [
    ['Date', 'Category', 'Description', 'Amount', 'Method'],
    ...expenses.map((x) => [String(x.expense_date).slice(0, 10), x.category, x.description, x.amount, x.payment_method]),
  ]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1><Wallet size={22} /> {t('nav.finance')}</h1>
          <p>{t('fin.subtitle')}</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={exportPnl}><Download size={15} /> {t('fin.exportPnl')}</button>
          <button className="btn btn-primary" onClick={() => setShowForm(true)}><Plus size={15} /> {t('fin.add')}</button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi tone-success">
          <div className="kpi-label">{t('fin.income')}</div>
          <div className="kpi-value">{formatCurrency(cur.income)}</div>
          <div className="kpi-sub">{t('fin.thisMonth')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t('fin.expenses')}</div>
          <div className="kpi-value">{formatCurrency(cur.expenses)}</div>
          <div className="kpi-sub">{t('fin.lastMonth')}: {formatCurrency(prev?.expenses || 0)}</div>
        </div>
        <div className={`kpi ${cur.net < 0 ? 'tone-danger' : 'tone-success'}`}>
          <div className="kpi-label">{t('fin.net')}</div>
          <div className="kpi-value">{formatCurrency(cur.net)}</div>
          <div className="kpi-sub">{t('fin.margin', { n: margin })}</div>
        </div>
      </div>

      <div className="dash-row dash-row-main">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('fin.incomeVsExpenses')}</h2>
            <div className="legend">
              <span><i style={{ background: 'var(--accent)' }} />{t('fin.income')}</span>
              <span><i style={{ background: 'var(--border-strong)' }} />{t('fin.expenses')}</span>
            </div>
          </div>
          <BarChart
            data={chart}
            series={[
              { key: 'income', className: 'bar-income', label: t('fin.income') },
              { key: 'expenses', className: 'bar-expense', label: t('fin.expenses') },
            ]}
            format={(n) => formatMoney(n, { compact: true })}
            ariaLabel={t('fin.incomeVsExpenses')}
            height={220}
          />
        </div>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t('fin.byCategory')}</h2>
            <span className="card-sub">{t('fin.thisMonth')}</span>
          </div>
          {summary.byCategory.length
            ? <ShareBars rows={summary.byCategory.map((c) => ({ label: catLabel(c.category), value: c.total, caption: formatCurrency(c.total) }))} />
            : <p className="muted" style={{ padding: '1.5rem 0', textAlign: 'center' }}>{t('fin.noExpenses')}</p>}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">{t('fin.ledger')}</h2>
          <div className="row">
            <select className="form-control" style={{ width: 170 }} value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('fin.category')}>
              <option value="">{t('fin.allCategories')}</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
            </select>
            <button className="btn btn-secondary" onClick={exportExpenses} disabled={!expenses.length}><Download size={15} /> CSV</button>
          </div>
        </div>
        {expenses.length === 0 ? <EmptyState icon={Wallet} message={t('fin.noExpenses')} /> : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>{t('fin.date')}</th><th>{t('fin.category')}</th><th>{t('fin.description')}</th>
                  <th>{t('fin.method')}</th><th className="num">{t('fin.amount')}</th><th />
                </tr>
              </thead>
              <tbody>
                {expenses.map((x) => (
                  <tr key={x.id}>
                    <td>{formatDate(x.expense_date)}</td>
                    <td><span className="badge badge-info">{catLabel(x.category)}</span></td>
                    <td>{x.description || '—'}</td>
                    <td style={{ textTransform: 'capitalize' }}>{x.payment_method.replace('_', ' ')}</td>
                    <td className="num"><strong>{formatCurrency(x.amount)}</strong></td>
                    <td style={{ textAlign: 'end' }}>
                      <button className="btn btn-ghost btn-icon btn-sm" onClick={() => remove(x.id)} aria-label="Delete"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div className="modal-overlay" onMouseDown={() => setShowForm(false)}>
          <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="modal-header">
              <h2>{t('fin.add')}</h2>
              <button type="button" className="modal-close" onClick={() => setShowForm(false)} aria-label={t('common.close')}><X size={18} /></button>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>{t('fin.category')}</label>
                <select className="form-control" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>{t('fin.amount')} ({currencySymbol()}) <span className="required">*</span></label>
                <input type="number" min="0" step="0.01" required className="form-control" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} autoFocus />
              </div>
              <div className="form-group">
                <label>{t('fin.date')}</label>
                <input type="date" required className="form-control" value={form.expense_date} max={localISODate()} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
              </div>
              <div className="form-group">
                <label>{t('fin.method')}</label>
                <select className="form-control" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })}>
                  {METHODS.map((m) => <option key={m} value={m}>{m.replace('_', ' ')}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label>{t('fin.description')}</label>
              <input className="form-control" maxLength={255} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>{t('common.cancel')}</button>
              <button className="btn btn-primary" disabled={saving}>{t('common.save')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
