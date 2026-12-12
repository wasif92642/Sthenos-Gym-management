import { useState } from 'react';
import { MessageCircle, Smartphone, Copy, Check, Send } from 'lucide-react';
import { aiAPI } from '../../services/api';
import { useI18n } from '../../context/I18nContext';
import { EmptyState, formatCurrency } from '../Shared';
import toast from 'react-hot-toast';

export default function ReminderQueue() {
  const { t, lang, languages } = useI18n();
  const [scope, setScope] = useState('overdue');
  const [language, setLanguage] = useState(lang);
  const [items, setItems] = useState(null);
  const [sent, setSent] = useState({});
  const [busy, setBusy] = useState(false);

  const build = async () => {
    setBusy(true);
    try {
      const res = await aiAPI.bulkReminders({ scope, language });
      setItems(res.data.data);
      setSent({});
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to build queue');
    } finally {
      setBusy(false);
    }
  };

  const markSent = (id) => setSent((s) => ({ ...s, [id]: true }));
  const copy = async (item) => {
    try { await navigator.clipboard.writeText(item.message); toast.success(t('common.copied')); markSent(item.fee_id); } catch { toast.error('Copy failed'); }
  };
  const done = items ? items.filter((i) => sent[i.fee_id]).length : 0;

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title"><Send size={15} /> {t('ai.queue.title')}</h2>
          <p className="card-sub">{t('ai.queue.subtitle')}</p>
        </div>
      </div>

      <div className="filters-bar">
        <div className="form-group">
          <label>{t('ai.queue.who')}</label>
          <select className="form-control" value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="overdue">{t('ai.queue.overdue')}</option>
            <option value="due_today">{t('ai.queue.dueToday')}</option>
          </select>
        </div>
        <div className="form-group">
          <label>{t('common.language')}</label>
          <select className="form-control" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </div>
        <button className="btn btn-primary" onClick={build} disabled={busy}>{t('ai.queue.build')}</button>
        {items && items.length > 0 && <span className="muted">{t('ai.queue.progress', { done, total: items.length })}</span>}
      </div>

      {items && (items.length === 0 ? <EmptyState icon={Check} message={t('ai.queue.none')} /> : (
        <div className="table-container">
          <table>
            <thead><tr><th>{t('common.member')}</th><th className="num">{t('fin.amount')}</th><th>{t('ai.queue.message')}</th><th /></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.fee_id} style={{ opacity: sent[i.fee_id] ? 0.5 : 1 }}>
                  <td><div className="list-main"><span className="list-title">{i.name}</span><span className="list-meta">{i.phone}</span></div></td>
                  <td className="num">{formatCurrency(i.amount)}</td>
                  <td style={{ maxWidth: 380 }}><span className="list-meta" style={{ whiteSpace: 'normal' }} dir="auto">{i.message}</span></td>
                  <td style={{ textAlign: 'end', whiteSpace: 'nowrap' }}>
                    {i.whatsappUrl && (
                      <a className="btn btn-success btn-sm" href={i.whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={() => markSent(i.fee_id)}>
                        <MessageCircle size={14} /> WhatsApp
                      </a>
                    )}
                    {i.smsUrl && <a className="btn btn-secondary btn-sm" style={{ marginInlineStart: 6 }} href={i.smsUrl} onClick={() => markSent(i.fee_id)}><Smartphone size={14} /> SMS</a>}
                    <button className="btn btn-ghost btn-icon btn-sm" style={{ marginInlineStart: 6 }} onClick={() => copy(i)} aria-label={t('common.copy')}><Copy size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
