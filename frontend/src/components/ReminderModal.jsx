import { useCallback, useEffect, useState } from 'react';
import { X, MessageCircle, Smartphone, RefreshCw, Copy } from 'lucide-react';
import { aiAPI } from '../services/api';
import { useI18n } from '../context/I18nContext';
import toast from 'react-hot-toast';

export default function ReminderModal({ fee, onClose }) {
  const { t, lang, languages } = useI18n();
  const [language, setLanguage] = useState(lang);
  const [tone, setTone] = useState('friendly');
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');

  const draft = useCallback(async () => {
    setLoading(true);
    try {
      const res = await aiAPI.reminder({ fee_id: fee.id, language, tone });
      setResult(res.data.data);
      setMessage(res.data.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to draft reminder');
    } finally {
      setLoading(false);
    }
  }, [fee.id, language, tone]);

  useEffect(() => { draft(); }, [draft]);

  // Keep links in sync with manual edits to the draft.
  const waUrl = result?.whatsappUrl
    ? `${result.whatsappUrl.split('?text=')[0]}?text=${encodeURIComponent(message)}`
    : null;
  const smsUrl = result?.smsUrl ? `${result.smsUrl.split('?body=')[0]}?body=${encodeURIComponent(message)}` : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success(t('common.copied'));
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t('ai.reminder.title')} — {fee.name}</h2>
          <button className="modal-close" onClick={onClose} aria-label={t('common.close')}><X size={20} /></button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div className="form-group">
            <label>{t('common.language')}</label>
            <select className="form-control" value={language} onChange={(e) => setLanguage(e.target.value)}>
              {languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>{t('ai.reminder.tone')}</label>
            <select className="form-control" value={tone} onChange={(e) => setTone(e.target.value)}>
              {['friendly', 'formal', 'firm'].map((x) => <option key={x} value={x}>{t(`ai.reminder.${x}`)}</option>)}
            </select>
          </div>
        </div>

        <textarea
          className="form-control"
          rows={6}
          value={loading ? t('ai.reminder.drafting') : message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={loading}
          dir="auto"
        />
        {result && !loading && (
          <p className="ai-muted" style={{ marginTop: 6 }}>{t(`ai.reminder.source.${result.source}`)}</p>
        )}

        <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={draft} disabled={loading}>
            <RefreshCw size={16} /> {t('ai.reminder.regenerate')}
          </button>
          <button className="btn btn-secondary" onClick={copy} disabled={loading}>
            <Copy size={16} /> {t('common.copy')}
          </button>
          {smsUrl && (
            <a className="btn btn-secondary" href={smsUrl}><Smartphone size={16} /> {t('ai.reminder.sms')}</a>
          )}
          {waUrl && (
            <a className="btn btn-success" href={waUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={16} /> {t('ai.reminder.whatsapp')}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
