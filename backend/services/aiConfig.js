/**
 * Bring-your-own-key AI configuration.
 * The API key is encrypted at rest (AES-256-GCM, key derived from JWT_SECRET) and is
 * never returned to the browser - only a masked hint is exposed.
 */
const pool = require('../config/db');
const { createBox } = require('../utils/secretBox');

const PROVIDERS = {
  anthropic: { label: 'Claude (Anthropic)', defaultModel: 'claude-sonnet-5-5', models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'] },
  openai: { label: 'OpenAI', defaultModel: 'gpt-4o-mini', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'] },
  gemini: { label: 'Google Gemini', defaultModel: 'gemini-2.0-flash', models: ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'] },
};

const { encrypt, decrypt } = createBox('sthenos-ai-config');

let cache = null;
let cacheAt = 0;

async function loadAll() {
  if (cache && Date.now() - cacheAt < 15000) return cache;
  const [rows] = await pool.execute('SELECT config_key, config_value FROM ai_config');
  cache = Object.fromEntries(rows.map((r) => [r.config_key, r.config_value]));
  cacheAt = Date.now();
  return cache;
}

function invalidate() { cache = null; }

async function setValue(key, value) {
  await pool.execute(
    `INSERT INTO ai_config (config_key, config_value) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,
    [key, value]
  );
}

/** What the AI client needs at call time. Returns apiKey = null when not configured. */
async function getRuntime() {
  const c = await loadAll();
  const provider = PROVIDERS[c.provider] ? c.provider : 'anthropic';
  const model = c.model || PROVIDERS[provider].defaultModel;

  if (c.api_key_enc && c.api_key_provider === provider) {
    const apiKey = decrypt(c.api_key_enc);
    if (apiKey) return { provider, model, apiKey, source: 'database' };
  }
  if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    return { provider, model, apiKey: process.env.ANTHROPIC_API_KEY, source: 'environment' };
  }
  return { provider, model, apiKey: null, source: 'none' };
}

async function getPublic() {
  const c = await loadAll();
  const rt = await getRuntime();
  return {
    provider: rt.provider,
    model: rt.model,
    hasKey: Boolean(rt.apiKey),
    keySource: rt.source,
    keyHint: rt.source === 'database' ? c.api_key_hint || null : null,
    automation: {
      alerts: c.automation_alerts !== 'false',
      summary: c.automation_summary === 'true',
      summaryHour: Number.isInteger(Number(c.summary_hour)) ? Number(c.summary_hour) : 20,
    },
    providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, label: p.label, defaultModel: p.defaultModel, models: p.models })),
  };
}

async function save(input) {
  const c = await loadAll();
  const errors = [];
  const provider = input.provider !== undefined ? input.provider : (c.provider || 'anthropic');
  if (!PROVIDERS[provider]) errors.push('Unknown AI provider.');

  let model = input.model !== undefined ? String(input.model).trim() : c.model;
  if (model && !/^[\w.\-:/]{1,80}$/.test(model)) errors.push('Model name contains invalid characters.');

  const newKey = typeof input.api_key === 'string' ? input.api_key.trim() : '';
  if (newKey && (newKey.length < 10 || newKey.length > 400 || /\s/.test(newKey))) {
    errors.push('That does not look like a valid API key.');
  }

  const hour = input.summary_hour !== undefined ? Number(input.summary_hour) : null;
  if (hour !== null && !(Number.isInteger(hour) && hour >= 0 && hour <= 23)) errors.push('Summary hour must be 0-23.');
  if (errors.length) { const e = new Error(errors[0]); e.status = 400; throw e; }

  // A key only works with the provider it was created for; never send it to another one.
  const providerChanged = provider !== (c.provider || 'anthropic');
  if (providerChanged && !newKey) {
    await setValue('api_key_enc', '');
    await setValue('api_key_hint', '');
    await setValue('api_key_provider', '');
    if (input.model === undefined) model = '';
  }

  await setValue('provider', provider);
  await setValue('model', model || '');
  if (newKey) {
    await setValue('api_key_enc', encrypt(newKey));
    await setValue('api_key_hint', `…${newKey.slice(-4)}`);
    await setValue('api_key_provider', provider);
  }
  if (input.automation_alerts !== undefined) await setValue('automation_alerts', input.automation_alerts ? 'true' : 'false');
  if (input.automation_summary !== undefined) await setValue('automation_summary', input.automation_summary ? 'true' : 'false');
  if (hour !== null) await setValue('summary_hour', String(hour));
  invalidate();
}

async function clearKey() {
  await setValue('api_key_enc', '');
  await setValue('api_key_hint', '');
  await setValue('api_key_provider', '');
  invalidate();
}

module.exports = { PROVIDERS, getRuntime, getPublic, save, clearKey, loadAll };
