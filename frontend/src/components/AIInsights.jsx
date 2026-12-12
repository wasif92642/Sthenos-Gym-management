import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { aiAPI } from '../services/api';
import { useI18n } from '../context/I18nContext';
import { formatMoney } from '../utils/format';

const LEVEL_COLOR = { high: 'var(--danger)', medium: 'var(--warning)', low: 'var(--success)' };

export default function AIInsights() {
  const { t } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    aiAPI.insights().then((res) => { if (alive) setData(res.data.data); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!data) return null;

  const { risks, forecast, riskSummary } = data;
  const atRisk = risks.filter((r) => r.level !== 'low').slice(0, 4);
  const TrendIcon = forecast.trend === 'up' ? TrendingUp : forecast.trend === 'down' ? TrendingDown : Minus;

  return (
    <section className="card ai-insights">
      <div className="card-header">
        <div>
          <h2 className="card-title"><Sparkles size={15} /> {t('ai.insights.title')}</h2>
          <p className="card-sub">{t('ai.insights.subtitle')}</p>
        </div>
        <Link to="/ai" className="btn-link-sm">{t('nav.ai')}</Link>
      </div>

      <div className="ai-insights-grid">
        <div className="ai-metric">
          <span className="ai-muted">{t('ai.insights.forecast')}</span>
          {forecast.monthsOfData > 0 ? (
            <>
              <strong className="ai-metric-value">{formatMoney(forecast.projectedThisMonth)}</strong>
              <span className={`delta ${forecast.trend === 'flat' ? 'flat' : forecast.trend}`}>
                <TrendIcon size={14} /> {t(`ai.insights.trend.${forecast.trend}`)}
              </span>
              <span className="ai-muted">{t('ai.insights.recurring', { amount: formatMoney(forecast.expectedRecurring) })}</span>
            </>
          ) : <span className="ai-muted">{t('ai.insights.notEnough')}</span>}
        </div>

        <div className="ai-metric">
          <span className="ai-muted">{t('ai.insights.revenueAtRisk')}</span>
          <strong className="ai-metric-value" style={{ color: riskSummary.revenueAtRisk ? 'var(--warning)' : undefined }}>
            {formatMoney(riskSummary.revenueAtRisk)}
          </strong>
          <span className="ai-muted">{t('ai.insights.atRisk')}: {riskSummary.high + riskSummary.medium}</span>
        </div>

        <div className="list">
          {atRisk.length === 0 ? <p className="ai-muted">{t('ai.insights.none')}</p> : atRisk.map((r) => (
            <Link key={r.id} to={`/customers/${r.id}`} className="list-item">
              <div className="list-main">
                <span className="list-title">{r.name}</span>
                <span className="list-meta">{r.reasons.slice(0, 2).map((x) => t(`ai.reason.${x.code}`, { v: x.value })).join(' · ')}</span>
              </div>
              <span className="ai-score" style={{ background: LEVEL_COLOR[r.level] }} title={t(`ai.level.${r.level}`)}>{r.score}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
