/**
 * Background automation: smart alerts (rule-based, no AI key needed) and
 * scheduled daily/weekly summaries (AI-written when a key is connected).
 */
const pool = require('../config/db');
const ai = require('./ai');
const aiConfig = require('./aiConfig');
const { buildGymSnapshot } = require('./snapshot');
const { getChurnRisks, getRevenueForecast } = require('../utils/analytics');
const { getGymSettings } = require('../utils/templateRenderer');

const LANGS = { en: 'English', ur: 'Urdu', ar: 'Arabic', es: 'Spanish', fr: 'French' };

function money(n, settings) {
  try {
    return new Intl.NumberFormat(settings.locale || 'en-US', {
      style: 'currency', currency: settings.currency || 'PKR', maximumFractionDigits: 0,
    }).format(Number(n) || 0);
  } catch { return String(Math.round(Number(n) || 0)); }
}

function isoWeekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - new Date(Date.UTC(y, 0, 1))) / 86400000 + 1) / 7);
  return `${y}-W${w}`;
}

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function notify({ severity = 'info', kind, title, body, link, dedupeKey }) {
  const [res] = await pool.execute(
    `INSERT IGNORE INTO ai_notifications (severity, kind, title, body, link, dedupe_key) VALUES (?, ?, ?, ?, ?, ?)`,
    [severity, kind, title, body || null, link || null, dedupeKey]
  );
  return res.affectedRows > 0;
}

async function runSmartAlerts() {
  const settings = await getGymSettings();
  let created = 0;

  const [[overdue]] = await pool.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(fr.amount),0) AS total FROM fee_records fr
     JOIN customers c ON c.id = fr.customer_id WHERE fr.status='overdue' AND c.status='active'`
  );
  if (Number(overdue.count) > 0) {
    created += await notify({
      severity: Number(overdue.count) >= 10 ? 'critical' : 'warning',
      kind: 'overdue',
      title: `${overdue.count} overdue fee${overdue.count > 1 ? 's' : ''} outstanding`,
      body: `${money(overdue.total, settings)} is waiting to be collected from active members.`,
      link: '/fees',
      dedupeKey: `overdue:${dayKey()}`,
    }) ? 1 : 0;
  }

  const risks = await getChurnRisks({ limit: 25 });
  for (const r of risks.filter((x) => x.level === 'high').slice(0, 5)) {
    created += await notify({
      severity: 'warning',
      kind: 'churn_risk',
      title: `${r.name} may be about to leave`,
      body: `Retention risk score ${r.score}/100. ${money(r.monthly_fee, settings)} per month at stake.`,
      link: `/customers/${r.id}`,
      dedupeKey: `risk:${r.id}:${isoWeekKey()}`,
    }) ? 1 : 0;
  }

  const forecast = await getRevenueForecast();
  if (forecast.monthsOfData >= 3) {
    const avg = forecast.history.reduce((s, h) => s + h.total, 0) / forecast.history.length;
    if (avg > 0 && forecast.projectedThisMonth < avg * 0.8) {
      created += await notify({
        severity: 'warning',
        kind: 'revenue_dip',
        title: 'Collections are trending below average',
        body: `Projected ${money(forecast.projectedThisMonth, settings)} this month vs a ${money(avg, settings)} average.`,
        link: '/finance',
        dedupeKey: `revenue:${isoWeekKey()}`,
      }) ? 1 : 0;
    }
  }

  // Absent members - only once attendance is actually being used.
  const [[hasAttendance]] = await pool.execute('SELECT COUNT(*) AS c FROM attendance');
  if (Number(hasAttendance.c) > 0) {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 14);
    const [[absent]] = await pool.execute(
      `SELECT COUNT(*) AS c FROM customers c
       WHERE c.status='active' AND c.registration_date < ?
         AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.customer_id = c.id AND a.check_in >= ?)`,
      [cutoff, cutoff]
    );
    if (Number(absent.c) > 0) {
      created += await notify({
        severity: 'info',
        kind: 'absent',
        title: `${absent.c} active member${absent.c > 1 ? 's have' : ' has'} not visited in 14 days`,
        body: 'A friendly check-in message can help prevent cancellations.',
        link: '/active-customers',
        dedupeKey: `absent:${isoWeekKey()}`,
      }) ? 1 : 0;
    }
  }
  return created;
}

function rulesSummary(snap, period, settings) {
  const m = (n) => money(n, settings);
  const lines = [
    `${period === 'weekly' ? 'Weekly' : 'Daily'} summary for ${snap.gym} (${snap.today})`,
    '',
    `Members: ${snap.members.active} active, ${snap.members.inactive} inactive, ${snap.members.suspended} suspended.`,
    `Collections: ${m(snap.collectedToday.total)} today; ${m(snap.thisMonth.total)} this month (${snap.thisMonth.count} payments).`,
    `Outstanding: ${snap.overdue.count} overdue fees (${m(snap.overdue.total)}) and ${snap.pending.count} pending (${m(snap.pending.total)}).`,
    `Expenses this month: ${m(snap.expensesThisMonth)} - net ${m(snap.netThisMonth)}.`,
    `Attendance: ${snap.attendance.visitsToday} visits today, ${snap.attendance.visitsLast7Days} in the last 7 days.`,
  ];
  if (snap.atRiskMembers.length) {
    lines.push('', 'Members to follow up:');
    snap.atRiskMembers.slice(0, 5).forEach((r) => lines.push(`- ${r.name} (risk ${r.score}/100)`));
  }
  return lines.join('\n');
}

async function generateSummary(period = 'daily', language) {
  const settings = await getGymSettings();
  const snap = await buildGymSnapshot(settings);
  const rt = await aiConfig.getRuntime();
  const lang = LANGS[language] ? language : (LANGS[settings.language] ? settings.language : 'en');

  let content; let source = 'rules'; let provider = null;
  if (rt.apiKey) {
    try {
      content = await ai.ask({
        system: `You are the operations analyst for the gym "${settings.gym_name}". Write a ${period} business summary for the owner from the JSON data. Structure: 1) a two-sentence headline, 2) "What went well", 3) "Needs attention" with specific member names and amounts, 4) "Recommended actions" (max 3, concrete). Plain text with short bullet lines, no markdown tables, max 220 words. Use ${snap.currency} for money. Never invent numbers not in the data. Language: ${LANGS[lang]}.`,
        messages: [{ role: 'user', content: JSON.stringify(snap) }],
        maxTokens: 700,
      });
      source = 'ai'; provider = rt.provider;
    } catch (err) {
      console.warn('AI summary fell back to rules:', err.message);
    }
  }
  if (!content) content = rulesSummary(snap, period, settings);

  const [res] = await pool.execute(
    'INSERT INTO ai_summaries (period, content, source, provider) VALUES (?, ?, ?, ?)',
    [period, content, source, provider]
  );
  return { id: res.insertId, period, content, source, provider };
}

async function runScheduledSummaries() {
  const cfg = await aiConfig.getPublic();
  if (!cfg.automation.summary) return [];
  const now = new Date();
  if (now.getHours() < cfg.automation.summaryHour) return [];

  const made = [];
  const [[daily]] = await pool.execute(
    "SELECT COUNT(*) AS c FROM ai_summaries WHERE period='daily' AND DATE(created_at)=CURRENT_DATE()"
  );
  if (!Number(daily.c)) made.push(await generateSummary('daily'));

  if (now.getDay() === 0) { // Sunday
    const [[weekly]] = await pool.execute(
      "SELECT COUNT(*) AS c FROM ai_summaries WHERE period='weekly' AND created_at >= DATE_SUB(NOW(), INTERVAL 6 DAY)"
    );
    if (!Number(weekly.c)) made.push(await generateSummary('weekly'));
  }
  return made;
}

async function runAll() {
  await require('./membership').resumeExpiredFreezes();
  const cfg = await aiConfig.getPublic();
  const result = { alertsCreated: 0, summaries: 0 };
  if (cfg.automation.alerts) result.alertsCreated = await runSmartAlerts();
  result.summaries = (await runScheduledSummaries()).length;
  return result;
}

let timer = null;
function start() {
  if (timer) return;
  const tick = () => runAll().catch((e) => console.error('Automation error:', e.message));
  setTimeout(tick, 20000);
  timer = setInterval(tick, 30 * 60 * 1000);
  timer.unref?.();
}

module.exports = { start, runAll, runSmartAlerts, generateSummary };
