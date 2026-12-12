/**
 * Provider-agnostic LLM client (Claude, OpenAI, Gemini) using Node's built-in fetch.
 * Endpoints are fixed per provider; the key comes from the encrypted DB config.
 */
const aiConfig = require('./aiConfig');

function httpError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const ADAPTERS = {
  anthropic: {
    build: ({ apiKey, model, system, messages, maxTokens }) => ({
      url: 'https://api.anthropic.com/v1/messages',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: { model, max_tokens: maxTokens, system, messages },
    }),
    parse: (d) => (d.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
  },
  openai: {
    build: ({ apiKey, model, system, messages, maxTokens }) => ({
      url: 'https://api.openai.com/v1/chat/completions',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: { model, max_completion_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages] },
    }),
    parse: (d) => d.choices?.[0]?.message?.content || '',
  },
  gemini: {
    build: ({ apiKey, model, system, messages, maxTokens }) => ({
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      headers: { 'x-goog-api-key': apiKey },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: maxTokens },
      },
    }),
    parse: (d) => (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n'),
  },
};

async function isConfigured() {
  return Boolean((await aiConfig.getRuntime()).apiKey);
}

async function ask({ system, messages, maxTokens = 1024 }) {
  const rt = await aiConfig.getRuntime();
  if (!rt.apiKey) throw httpError('AI is not connected. Add your API key in AI Assistant → Connect.', 503);

  const req = ADAPTERS[rt.provider].build({ ...rt, system, messages, maxTokens });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);

  try {
    const res = await fetch(req.url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', ...req.headers },
      body: JSON.stringify(req.body),
    });

    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      console.error(`AI provider error (${rt.provider} ${res.status}):`, detail);
      if (res.status === 400 && /api key|API_KEY/i.test(detail)) throw httpError('The AI provider rejected the API key.', 502);
      if (res.status === 401 || res.status === 403) throw httpError('The AI provider rejected the API key.', 502);
      if (res.status === 404) throw httpError(`Model "${rt.model}" was not found for this provider. Check the model name.`, 502);
      if (res.status === 429) throw httpError('AI provider rate limit or quota reached. Check your plan and billing.', 502);
      throw httpError('AI request failed. Please try again.', 502);
    }

    const text = rt.provider && ADAPTERS[rt.provider].parse(await res.json());
    if (!text || !text.trim()) throw httpError('The AI returned an empty response.', 502);
    return text.trim();
  } catch (error) {
    if (error.name === 'AbortError') throw httpError('AI request timed out.', 504);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { ask, isConfigured };
