import { useCallback, useEffect, useState } from 'react';
import { FileText, Sparkles } from 'lucide-react';
import { aiAPI } from '../../services/api';
import { useI18n } from '../../context/I18nContext';
import { LoadingSpinner, EmptyState } from '../Shared';
import { timeAgo } from '../../utils/format';
import toast from 'react-hot-toast';

export default function SummariesPanel({ configured }) {
  const { t, lang } = useI18n();
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    aiAPI.summaries().then((res) => setItems(res.data.data)).catch(() => setItems([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const generate = async (period) => {
    setBusy(period);
    try {
      await aiAPI.createSummary({ period, language: lang });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title"><FileText size={15} /> {t('ai.sum.title')}</h2>
            <p className="card-sub">{configured ? t('ai.sum.subAi') : t('ai.sum.subRules')}</p>
          </div>
          <div className="row">
            <button className="btn btn-secondary" disabled={!!busy} onClick={() => generate('daily')}>{busy === 'daily' ? t('ai.chat.thinking') : t('ai.sum.daily')}</button>
            <button className="btn btn-secondary" disabled={!!busy} onClick={() => generate('weekly')}>{busy === 'weekly' ? t('ai.chat.thinking') : t('ai.sum.weekly')}</button>
          </div>
        </div>
        {!configured && <div className="ai-banner"><Sparkles size={18} /> {t('ai.sum.connectHint')}</div>}
        {items === null ? <LoadingSpinner /> : items.length === 0 ? <EmptyState icon={FileText} message={t('ai.sum.empty')} /> : (
          <div className="stack">
            {items.map((s) => (
              <article key={s.id}>
                <div className="row spread" style={{ marginBottom: 6 }}>
                  <div className="row">
                    <span className="badge badge-info" style={{ textTransform: 'capitalize' }}>{t(`ai.sum.${s.period}`)}</span>
                    <span className="badge">{s.source === 'ai' ? t('ai.sum.byAi', { provider: s.provider }) : t('ai.sum.byRules')}</span>
                  </div>
                  <time className="muted" style={{ fontSize: 12.5 }}>{timeAgo(s.created_at, lang)}</time>
                </div>
                <pre className="ai-summary-text" dir="auto">{s.content}</pre>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
