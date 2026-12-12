// Module-level formatting config so plain (non-hook) helpers stay locale-aware.
// I18nProvider updates this whenever the gym's currency/locale or user language changes.
let config = { currency: 'PKR', locale: 'en-PK' };

export function setFormatConfig(next) {
  config = { ...config, ...next };
}

export function getFormatConfig() {
  return config;
}

export const CURRENCIES = [
  { code: 'PKR', name: 'Pakistani Rupee' },
  { code: 'USD', name: 'US Dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' },
  { code: 'AED', name: 'UAE Dirham' },
  { code: 'SAR', name: 'Saudi Riyal' },
  { code: 'INR', name: 'Indian Rupee' },
  { code: 'BDT', name: 'Bangladeshi Taka' },
  { code: 'CAD', name: 'Canadian Dollar' },
  { code: 'AUD', name: 'Australian Dollar' },
  { code: 'TRY', name: 'Turkish Lira' },
  { code: 'EGP', name: 'Egyptian Pound' },
];

export const LOCALES = [
  { code: 'en-PK', name: 'English (Pakistan)' },
  { code: 'en-US', name: 'English (United States)' },
  { code: 'en-GB', name: 'English (United Kingdom)' },
  { code: 'en-AE', name: 'English (UAE)' },
  { code: 'ur-PK', name: 'اردو (Pakistan)' },
  { code: 'ar-SA', name: 'العربية (Saudi Arabia)' },
  { code: 'ar-AE', name: 'العربية (UAE)' },
  { code: 'es-ES', name: 'Español (España)' },
  { code: 'fr-FR', name: 'Français (France)' },
  { code: 'de-DE', name: 'Deutsch (Deutschland)' },
];

export const TIMEZONES = [
  'Asia/Karachi', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Kolkata', 'Asia/Dhaka', 'Europe/London',
  'Europe/Paris', 'Europe/Berlin', 'Europe/Istanbul', 'Africa/Cairo', 'America/New_York',
  'America/Chicago', 'America/Los_Angeles', 'America/Toronto', 'Australia/Sydney', 'UTC',
];

function safeIntl(fn, fallback) {
  try { return fn(); } catch { return fallback; }
}

export function formatMoney(amount, { compact = false } = {}) {
  const n = Number(amount) || 0;
  return safeIntl(
    () => new Intl.NumberFormat(config.locale, {
      style: 'currency',
      currency: config.currency,
      maximumFractionDigits: 0,
      notation: compact ? 'compact' : 'standard',
    }).format(n),
    `${config.currency} ${n.toLocaleString()}`
  );
}

export function currencySymbol() {
  return safeIntl(
    () => new Intl.NumberFormat(config.locale, { style: 'currency', currency: config.currency })
      .formatToParts(0).find((p) => p.type === 'currency')?.value || config.currency,
    config.currency
  );
}

export function formatDateLocal(date, options) {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  return safeIntl(
    () => d.toLocaleDateString(config.locale, options || { day: '2-digit', month: 'short', year: 'numeric' }),
    d.toDateString()
  );
}

export function timeAgo(date, lang = 'en') {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const seconds = Math.round((d.getTime() - Date.now()) / 1000);
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  const rtf = safeIntl(() => new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }), null);
  if (!rtf) return d.toLocaleString();
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, 'second');
}

export function formatTime(date) {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  return safeIntl(() => d.toLocaleTimeString(config.locale, { hour: '2-digit', minute: '2-digit' }), d.toTimeString().slice(0, 5));
}

export function localISODate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
