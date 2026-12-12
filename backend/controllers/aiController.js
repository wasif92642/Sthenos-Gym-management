const pool = require('../config/db');
const ai = require('../services/ai');
const aiConfig = require('../services/aiConfig');
const automation = require('../services/automation');
const { buildGymSnapshot } = require('../services/snapshot');
const { getChurnRisks, getRevenueForecast } = require('../utils/analytics');
const { getGymSettings } = require('../utils/templateRenderer');
const { toWhatsAppNumber } = require('../utils/phone');

const LANGUAGES = { en: 'English', ur: 'Urdu', ar: 'Arabic', es: 'Spanish', fr: 'French' };

const FALLBACK_REMINDERS = {
  en: ({ name, amount, month, gym }) => `Hello ${name}, this is a friendly reminder from ${gym}: your membership fee of ${amount} for ${month} is due. Please pay at your earliest convenience. Thank you!`,
  ur: ({ name, amount, month, gym }) => `السلام علیکم ${name}، ${gym} کی جانب سے یاد دہانی: ${month} کی ممبرشپ فیس ${amount} واجب الادا ہے۔ براہ کرم جلد ادائیگی کریں۔ شکریہ!`,
  ar: ({ name, amount, month, gym }) => `مرحباً ${name}، تذكير ودي من ${gym}: رسوم اشتراكك بمبلغ ${amount} عن ${month} مستحقة. يرجى السداد في أقرب وقت. شكراً لك!`,
  es: ({ name, amount, month, gym }) => `Hola ${name}, un recordatorio amable de ${gym}: tu cuota de ${amount} correspondiente a ${month} está pendiente. Por favor paga lo antes posible. ¡Gracias!`,
  fr: ({ name, amount, month, gym }) => `Bonjour ${name}, petit rappel de ${gym} : votre cotisation de ${amount} pour ${month} est due. Merci de régler dès que possible. Merci !`,
};

const pickLanguage = (code) => (LANGUAGES[code] ? code : 'en');

function formatMoney(amount, settings) {
  const currency = settings.currency || 'PKR';
  try {
    return new Intl.NumberFormat(settings.locale || 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(amount) || 0);
  } catch {
    return `${currency} ${Number(amount) || 0}`;
  }
}

const fail = (res, error, fallback) =>
  res.status(error.status || 500).json({ success: false, message: error.status ? error.message : fallback });

/* ---------- status & insights ---------- */

exports.status = async (req, res) => {
  try {
    const cfg = await aiConfig.getPublic();
    res.json({ success: true, data: { configured: cfg.hasKey, provider: cfg.provider, model: cfg.model } });
  } catch (error) {
    fail(res, error, 'Failed to load AI status.');
  }
};

exports.insights = async (req, res) => {
  try {
    const [risks, forecast, cfg] = await Promise.all([getChurnRisks({ limit: 15 }), getRevenueForecast(), aiConfig.getPublic()]);
    res.json({
      success: true,
      data: {
        risks,
        forecast,
        riskSummary: {
          high: risks.filter((r) => r.level === 'high').length,
          medium: risks.filter((r) => r.level === 'medium').length,
          revenueAtRisk: risks.filter((r) => r.level !== 'low').reduce((s, r) => s + r.monthly_fee, 0),
        },
        aiConfigured: cfg.hasKey,
      },
    });
  } catch (error) {
    console.error('AI insights error:', error);
    res.status(500).json({ success: false, message: 'Failed to compute insights.' });
  }
};

/* ---------- chat ---------- */

exports.chat = async (req, res) => {
  try {
    const { messages, language } = req.body;
    if (!Array.isArray(messages) || !messages.length) {
      return res.status(400).json({ success: false, message: 'messages are required.' });
    }
    const clean = messages.slice(-12).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 2000),
    }));
    if (clean[0].role !== 'user' || clean[clean.length - 1].role !== 'user') {
      return res.status(400).json({ success: false, message: 'Conversation must start and end with a user message.' });
    }

    const settings = await getGymSettings();
    const snapshot = await buildGymSnapshot(settings);
    const reply = await ai.ask({
      system: `You are the AI business assistant for the gym "${settings.gym_name}". You help the gym owner/staff understand membership, fee collection, attendance, expenses and retention. Answer ONLY from the live data snapshot below; if the data doesn't contain the answer, say so instead of guessing. Be concise, practical and use bullet points for lists. Format money in ${snapshot.currency}. Reply in ${LANGUAGES[pickLanguage(language)]}.\n\nLIVE DATA SNAPSHOT (JSON):\n${JSON.stringify(snapshot)}`,
      messages: clean,
      maxTokens: 900,
    });
    res.json({ success: true, data: { reply } });
  } catch (error) {
    fail(res, error, 'AI chat failed.');
  }
};

/* ---------- reminders ---------- */

function reminderVars(fee, settings) {
  const locale = settings.locale || 'en-US';
  return {
    name: fee.name,
    amount: formatMoney(fee.amount, settings),
    month: new Date(fee.fee_month).toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
    gym: settings.gym_name,
  };
}

function reminderLinks(fee, message, settings) {
  const wa = toWhatsAppNumber(fee.phone, settings.default_country_code);
  return {
    whatsappUrl: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(message)}` : null,
    smsUrl: fee.phone ? `sms:${fee.phone}?body=${encodeURIComponent(message)}` : null,
  };
}

exports.reminder = async (req, res) => {
  try {
    const { fee_id, language, tone } = req.body;
    const [rows] = await pool.execute(
      `SELECT fr.id, fr.amount, fr.fee_month, fr.due_date, fr.status, c.name, c.phone
       FROM fee_records fr JOIN customers c ON c.id = fr.customer_id WHERE fr.id = ?`,
      [fee_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Fee record not found.' });

    const fee = rows[0];
    const settings = await getGymSettings();
    const lang = pickLanguage(language);
    const useTone = ['friendly', 'formal', 'firm'].includes(tone) ? tone : 'friendly';
    const vars = reminderVars(fee, settings);

    let message; let source = 'template';
    if (await ai.isConfigured()) {
      try {
        message = await ai.ask({
          system: `You write short WhatsApp/SMS payment reminders for gyms. Output ONLY the message text, no quotes or preface. Max 60 words. No emojis unless friendly tone (max 1). Language: ${LANGUAGES[lang]}. Tone: ${useTone}.`,
          messages: [{
            role: 'user',
            content: `Gym: ${settings.gym_name}\nMember: ${fee.name}\nAmount due: ${vars.amount}\nFee month: ${vars.month}\nDue date: ${new Date(fee.due_date).toISOString().slice(0, 10)}\nStatus: ${fee.status}\nToday: ${new Date().toISOString().slice(0, 10)}`,
          }],
          maxTokens: 300,
        });
        source = 'ai';
      } catch (err) {
        console.warn('AI reminder fell back to template:', err.message);
      }
    }
    if (!message) message = FALLBACK_REMINDERS[lang](vars);

    res.json({ success: true, data: { message, source, language: lang, ...reminderLinks(fee, message, settings) } });
  } catch (error) {
    console.error('Reminder error:', error);
    res.status(500).json({ success: false, message: 'Failed to draft reminder.' });
  }
};

// Automation: a ready-to-send reminder queue for everyone who is overdue / due today.
exports.bulkReminders = async (req, res) => {
  try {
    const lang = pickLanguage(req.body.language);
    const scope = req.body.scope === 'due_today' ? 'due_today' : 'overdue';
    const settings = await getGymSettings();
    const where = scope === 'overdue'
      ? "fr.status = 'overdue'"
      : "fr.status = 'pending' AND fr.due_date = CURRENT_DATE()";
    const [rows] = await pool.execute(
      `SELECT fr.id, fr.amount, fr.fee_month, fr.due_date, c.name, c.phone, c.customer_code
       FROM fee_records fr JOIN customers c ON c.id = fr.customer_id
       WHERE ${where} AND c.status = 'active' ORDER BY fr.due_date ASC LIMIT 100`
    );
    const data = rows.map((fee) => {
      const message = FALLBACK_REMINDERS[lang](reminderVars(fee, settings));
      return {
        fee_id: fee.id, name: fee.name, customer_code: fee.customer_code, phone: fee.phone,
        amount: Number(fee.amount), due_date: fee.due_date, message, ...reminderLinks(fee, message, settings),
      };
    });
    res.json({ success: true, data });
  } catch (error) {
    console.error('Bulk reminders error:', error);
    res.status(500).json({ success: false, message: 'Failed to build reminder queue.' });
  }
};

/* ---------- workout plans ---------- */

exports.workoutPlan = async (req, res) => {
  try {
    const { customer_id, goal, days_per_week, language } = req.body;
    const [rows] = await pool.execute(
      'SELECT name, age, package_type_name, notes FROM customers WHERE id = ?', [customer_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Member not found.' });

    const days = Math.min(Math.max(parseInt(days_per_week, 10) || 4, 2), 7);
    const member = rows[0];
    const plan = await ai.ask({
      system: `You are a certified strength & conditioning coach assistant. Produce a safe, practical weekly gym workout plan as clear plain text (day headings, exercises with sets x reps, short warm-up/cool-down). Add a one-line reminder to consult a doctor if the member has any health condition. Language: ${LANGUAGES[pickLanguage(language)]}.`,
      messages: [{
        role: 'user',
        content: `Member age: ${member.age || 'unknown'}\nGoal: ${String(goal || 'general fitness').slice(0, 200)}\nDays per week: ${days}\nMembership: ${member.package_type_name || 'standard'}\nCoach notes: ${String(member.notes || 'none').slice(0, 300)}`,
      }],
      maxTokens: 1400,
    });
    res.json({ success: true, data: { plan, member: member.name } });
  } catch (error) {
    fail(res, error, 'Failed to generate plan.');
  }
};

/* ---------- connection (bring your own key) ---------- */

exports.getConfig = async (req, res) => {
  try {
    res.json({ success: true, data: await aiConfig.getPublic() });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load AI configuration.' });
  }
};

exports.saveConfig = async (req, res) => {
  try {
    await aiConfig.save(req.body);
    res.json({ success: true, data: await aiConfig.getPublic() });
  } catch (error) {
    fail(res, error, 'Failed to save AI configuration.');
  }
};

exports.removeKey = async (req, res) => {
  try {
    await aiConfig.clearKey();
    res.json({ success: true, data: await aiConfig.getPublic() });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to remove key.' });
  }
};

exports.testConnection = async (req, res) => {
  try {
    const started = Date.now();
    const reply = await ai.ask({
      system: 'You are a connectivity test. Reply with exactly: OK',
      messages: [{ role: 'user', content: 'ping' }],
      maxTokens: 20,
    });
    res.json({ success: true, data: { reply: reply.slice(0, 40), ms: Date.now() - started } });
  } catch (error) {
    fail(res, error, 'Connection test failed.');
  }
};

/* ---------- summaries, notifications, automation ---------- */

exports.listSummaries = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, period, content, source, provider, created_at FROM ai_summaries ORDER BY created_at DESC, id DESC LIMIT 20'
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load summaries.' });
  }
};

exports.createSummary = async (req, res) => {
  try {
    const period = req.body.period === 'weekly' ? 'weekly' : 'daily';
    res.status(201).json({ success: true, data: await automation.generateSummary(period, req.body.language) });
  } catch (error) {
    console.error('Summary error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate summary.' });
  }
};

exports.listNotifications = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, severity, kind, title, body, link, is_read, created_at FROM ai_notifications ORDER BY created_at DESC, id DESC LIMIT 40'
    );
    const [[unread]] = await pool.execute('SELECT COUNT(*) AS c FROM ai_notifications WHERE is_read = 0');
    res.json({ success: true, data: rows, unread: Number(unread.c) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load notifications.' });
  }
};

exports.markNotificationRead = async (req, res) => {
  try {
    await pool.execute('UPDATE ai_notifications SET is_read = 1 WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update notification.' });
  }
};

exports.markAllNotificationsRead = async (req, res) => {
  try {
    await pool.execute('UPDATE ai_notifications SET is_read = 1 WHERE is_read = 0');
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update notifications.' });
  }
};

exports.runAutomation = async (req, res) => {
  try {
    res.json({ success: true, data: await automation.runAll() });
  } catch (error) {
    console.error('Automation run error:', error);
    res.status(500).json({ success: false, message: 'Automation run failed.' });
  }
};
