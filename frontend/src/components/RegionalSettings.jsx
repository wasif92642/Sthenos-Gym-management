import { useEffect, useState } from 'react';
import { Globe, Save } from 'lucide-react';
import { templateAPI } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../context/I18nContext';
import { CURRENCIES, LOCALES, TIMEZONES } from '../utils/format';
import toast from 'react-hot-toast';

export default function RegionalSettings() {
  const { theme, updateTheme } = useTheme();
  const { t, lang, setLang, languages } = useI18n();
  const [form, setForm] = useState({
    currency: 'PKR', locale: 'en-PK', timezone: 'Asia/Karachi', default_country_code: '92',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      currency: theme?.currency || 'PKR',
      locale: theme?.locale || 'en-PK',
      timezone: theme?.timezone || 'Asia/Karachi',
      default_country_code: theme?.default_country_code || '92',
    });
  }, [theme?.currency, theme?.locale, theme?.timezone, theme?.default_country_code]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  let preview = '';
  try {
    preview = `${new Intl.NumberFormat(form.locale, { style: 'currency', currency: form.currency, maximumFractionDigits: 0 }).format(12500)} · ${new Date().toLocaleDateString(form.locale, { dateStyle: 'long', timeZone: form.timezone })}`;
  } catch {
    preview = '—';
  }

  const save = async () => {
    const code = String(form.default_country_code).replace(/\D/g, '');
    setSaving(true);
    try {
      const payload = { ...form, default_country_code: code };
      const res = await templateAPI.updateGymSettings(payload);
      updateTheme(res.data.data);
      toast.success(t('settings.regional.saved'));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: '1.5rem' }}>
      <h3 className="card-title" style={{ marginBottom: '0.25rem' }}><Globe size={18} /> {t('settings.regional.title')}</h3>
      <p className="ai-muted" style={{ marginBottom: '1rem' }}>{t('settings.regional.desc')}</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div className="form-group">
          <label>{t('settings.regional.language')}</label>
          <select className="form-control" value={lang} onChange={(e) => setLang(e.target.value)}>
            {languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>{t('settings.regional.currency')}</label>
          <select className="form-control" value={form.currency} onChange={set('currency')}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>{t('settings.regional.locale')}</label>
          <select className="form-control" value={form.locale} onChange={set('locale')}>
            {LOCALES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>{t('settings.regional.timezone')}</label>
          <select className="form-control" value={form.timezone} onChange={set('timezone')}>
            {TIMEZONES.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>{t('settings.regional.country')}</label>
          <input className="form-control" inputMode="numeric" value={form.default_country_code} onChange={set('default_country_code')} />
          <small className="ai-muted">{t('settings.regional.countryHint')}</small>
        </div>
      </div>

      <p style={{ marginTop: '0.75rem' }}>
        <span className="ai-muted">{t('settings.regional.preview')}: </span><strong>{preview}</strong>
      </p>
      <button className="btn btn-primary" onClick={save} disabled={saving} style={{ marginTop: '0.75rem' }}>
        <Save size={16} /> {t('common.save')}
      </button>
    </div>
  );
}
