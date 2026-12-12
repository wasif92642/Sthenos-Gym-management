import { useCallback, useEffect, useState } from 'react';
import { Check, KeyRound, Plug, Trash2, Zap, ShieldCheck, ExternalLink } from 'lucide-react';
import { aiAPI } from '../../services/api';
import { useI18n } from '../../context/I18nContext';
import { LoadingSpinner } from '../Shared';
import toast from 'react-hot-toast';

const KEY_LINKS = {
  anthropic: 'https://console.anthropic.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey',
};

export default function ConnectPanel({ onChanged }) {
  const { t } = useI18n();
  const [cfg, setCfg] = useState(null);
  const [provider, setProvider] = useState('anthropic');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [alerts, setAlerts] = useState(true);
  const [summary, setSummary] = useState(false);
  const [hour, setHour] = useState(20);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState(null);

  const apply = useCallback((c) => {
    setCfg(c);
    setProvider(c.provider);
    setModel(c.model || '');
    setAlerts(c.automation.alerts);
    setSummary(c.automation.summary);
    setHour(c.automation.summaryHour);
  }, []);

  useEffect(() => {
    aiAPI.getConfig().then((res) => apply(res.data.data)).catch((err) => toast.error(err.response?.data?.message || 'Failed to load'));
  }, [apply]);

  if (!cfg) return <LoadingSpinner />;

  const def = cfg.providers.find((p) => p.id === provider);
  const keyMatchesProvider = cfg.hasKey && provider === cfg.provider;

  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      const res = await fn();
      if (okMsg) toast.success(okMsg);
      return res;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Request failed');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const res = await run(() => aiAPI.saveConfig({
      provider, model: model.trim() || def.defaultModel, api_key: apiKey || undefined,
      automation_alerts: alerts, automation_summary: summary, summary_hour: Number(hour),
    }), t('ai.connect.saved'));
    if (res) { apply(res.data.data); setApiKey(''); setTest(null); onChanged?.(); }
  };

  const testConnection = async () => {
    setTest(null);
    try {
      setBusy(true);
      const res = await aiAPI.testConnection();
      setTest({ ok: true, ms: res.data.data.ms });
    } catch (err) {
      setTest({ ok: false, message: err.response?.data?.message || 'Connection failed' });
    } finally {
      setBusy(false);
    }
  };

  const removeKey = async () => {
    if (!window.confirm(t('ai.connect.confirmRemove'))) return;
    const res = await run(() => aiAPI.removeKey(), t('ai.connect.removed'));
    if (res) { apply(res.data.data); setTest(null); onChanged?.(); }
  };

  const runNow = async () => {
    const res = await run(() => aiAPI.runAutomation());
    if (res) toast.success(t('ai.connect.ranNow', { n: res.data.data.alertsCreated, s: res.data.data.summaries }));
  };

  return (
    <div className="stack">
      <div className={`ai-banner ${cfg.hasKey ? 'ok' : ''}`} style={{ marginBottom: 0 }}>
        {cfg.hasKey ? <Check size={18} /> : <Plug size={18} />}
        <span>
          {cfg.hasKey
            ? t('ai.connect.connected', { provider: cfg.providers.find((p) => p.id === cfg.provider).label, model: cfg.model })
            : t('ai.connect.notConnected')}
          {cfg.keySource === 'environment' && <> ({t('ai.connect.fromEnv')})</>}
        </span>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title"><KeyRound size={15} /> {t('ai.connect.title')}</h2>
            <p className="card-sub">{t('ai.connect.subtitle')}</p>
          </div>
        </div>

        <div className="provider-grid" role="radiogroup" aria-label={t('ai.connect.provider')}>
          {cfg.providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={provider === p.id}
              className={`provider-card ${provider === p.id ? 'selected' : ''}`}
              onClick={() => { setProvider(p.id); setModel(p.id === cfg.provider ? cfg.model : p.defaultModel); setApiKey(''); }}
            >
              <strong>{p.label}</strong>
              <span>{p.defaultModel}</span>
              {provider === p.id && <Check size={16} className="provider-check" />}
            </button>
          ))}
        </div>

        <div className="form-row" style={{ marginTop: '1.25rem' }}>
          <div className="form-group">
            <label htmlFor="ai-model">{t('ai.connect.model')}</label>
            <input id="ai-model" className="form-control" list="ai-model-list" value={model} onChange={(e) => setModel(e.target.value)} placeholder={def.defaultModel} />
            <datalist id="ai-model-list">{def.models.map((m) => <option key={m} value={m} />)}</datalist>
            <small>{t('ai.connect.modelHint')}</small>
          </div>
          <div className="form-group">
            <label htmlFor="ai-key">{t('ai.connect.apiKey')}</label>
            <input
              id="ai-key"
              type="password"
              className="form-control"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={keyMatchesProvider && cfg.keyHint ? `${t('ai.connect.saved2')} ${cfg.keyHint}` : t('ai.connect.paste')}
              autoComplete="off"
              spellCheck={false}
            />
            <small>
              <a href={KEY_LINKS[provider]} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                {t('ai.connect.getKey')} <ExternalLink size={11} style={{ verticalAlign: -1 }} />
              </a>
            </small>
          </div>
        </div>

        <div className="trust-note"><ShieldCheck size={16} /> <span>{t('ai.connect.privacy')}</span></div>

        <div className="row" style={{ marginTop: '1rem' }}>
          <button className="btn btn-primary" onClick={save} disabled={busy}>{t('common.save')}</button>
          <button className="btn btn-secondary" onClick={testConnection} disabled={busy || !cfg.hasKey || provider !== cfg.provider}><Zap size={15} /> {t('ai.connect.test')}</button>
          {cfg.keySource === 'database' && (
            <button className="btn btn-ghost" style={{ color: 'var(--danger)' }} onClick={removeKey} disabled={busy}><Trash2 size={15} /> {t('ai.connect.remove')}</button>
          )}
        </div>
        {test && (
          <div className={`ai-banner ${test.ok ? 'ok' : 'err'}`} style={{ marginTop: '1rem', marginBottom: 0 }} role="status">
            {test.ok ? t('ai.connect.testOk', { ms: test.ms }) : test.message}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title"><Zap size={15} /> {t('ai.auto.title')}</h2>
            <p className="card-sub">{t('ai.auto.subtitle')}</p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={runNow} disabled={busy}>{t('ai.auto.runNow')}</button>
        </div>

        <label className="switch-row">
          <input type="checkbox" checked={alerts} onChange={(e) => setAlerts(e.target.checked)} />
          <span><strong>{t('ai.auto.alerts')}</strong><small>{t('ai.auto.alertsDesc')}</small></span>
        </label>
        <label className="switch-row">
          <input type="checkbox" checked={summary} onChange={(e) => setSummary(e.target.checked)} />
          <span>
            <strong>{t('ai.auto.summary')}</strong>
            <small>{cfg.hasKey ? t('ai.auto.summaryDescAi') : t('ai.auto.summaryDescRules')}</small>
          </span>
        </label>
        {summary && (
          <div className="form-group" style={{ maxWidth: 220, marginInlineStart: '1.9rem' }}>
            <label htmlFor="sum-hour">{t('ai.auto.hour')}</label>
            <select id="sum-hour" className="form-control" value={hour} onChange={(e) => setHour(e.target.value)}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>)}
            </select>
          </div>
        )}
        <button className="btn btn-primary" onClick={save} disabled={busy} style={{ marginTop: '0.5rem' }}>{t('common.save')}</button>
      </div>
    </div>
  );
}
