const pool = require('../config/db');

/**
 * Explainable churn-risk score (0-100) per active member, computed from payment behaviour.
 * Works without any AI key; the AI layer only narrates the result.
 */
async function getChurnRisks({ limit = 50 } = {}) {
  const [rows] = await pool.execute(
    `SELECT c.id, c.name, c.customer_code, c.phone, c.package_type_name, c.monthly_fee,
            c.registration_date,
            SUM(fr.status = 'overdue') AS overdue_count,
            SUM(fr.status = 'paid') AS paid_count,
            SUM(fr.status = 'paid' AND DATE(fr.paid_date) > fr.due_date) AS late_paid_count,
            COALESCE(AVG(CASE WHEN fr.status = 'paid' THEN GREATEST(DATEDIFF(DATE(fr.paid_date), fr.due_date), 0) END), 0) AS avg_days_late,
            MAX(CASE WHEN fr.status = 'paid' THEN fr.paid_date END) AS last_paid_date,
            COALESCE(SUM(CASE WHEN fr.status = 'overdue' THEN fr.amount END), 0) AS overdue_amount
     FROM customers c
     LEFT JOIN fee_records fr ON fr.customer_id = c.id
     WHERE c.status = 'active'
     GROUP BY c.id`
  );

  const now = Date.now();
  const scored = rows.map((r) => {
    const overdue = Number(r.overdue_count) || 0;
    const paid = Number(r.paid_count) || 0;
    const late = Number(r.late_paid_count) || 0;
    const avgLate = Number(r.avg_days_late) || 0;
    const daysSincePaid = r.last_paid_date
      ? Math.floor((now - new Date(r.last_paid_date).getTime()) / 86400000)
      : null;
    const tenureDays = Math.floor((now - new Date(r.registration_date).getTime()) / 86400000);

    const reasons = [];
    let score = 0;

    if (overdue > 0) {
      score += Math.min(overdue * 22, 55);
      reasons.push({ code: 'overdue', value: overdue });
    }
    if (paid > 0 && late / paid >= 0.4) {
      score += Math.round((late / paid) * 15);
      reasons.push({ code: 'late_payer', value: Math.round((late / paid) * 100) });
    }
    if (avgLate >= 5) {
      score += Math.min(Math.round(avgLate), 15);
      reasons.push({ code: 'avg_delay', value: Math.round(avgLate) });
    }
    if (daysSincePaid !== null && daysSincePaid > 45) {
      score += 15;
      reasons.push({ code: 'no_recent_payment', value: daysSincePaid });
    }
    if (paid === 0 && tenureDays > 30) {
      score += 15;
      reasons.push({ code: 'never_paid', value: tenureDays });
    }

    score = Math.max(0, Math.min(100, score));
    return {
      id: r.id,
      name: r.name,
      customer_code: r.customer_code,
      phone: r.phone,
      package_type_name: r.package_type_name,
      monthly_fee: Number(r.monthly_fee),
      overdue_amount: Number(r.overdue_amount),
      score,
      level: score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low',
      reasons,
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Linear-regression revenue forecast over the last 6 paid months. */
async function getRevenueForecast() {
  const [rows] = await pool.execute(
    `SELECT DATE_FORMAT(paid_date, '%Y-%m') AS month, COALESCE(SUM(paid_amount), 0) AS total
     FROM fee_records
     WHERE status = 'paid'
       AND paid_date >= DATE_SUB(DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01'), INTERVAL 6 MONTH)
       AND paid_date < DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01')
     GROUP BY month ORDER BY month ASC`
  );

  const history = rows.map((r) => ({ month: r.month, total: Number(r.total) }));
  const n = history.length;
  let predicted = 0;
  let trend = 'flat';

  if (n === 1) {
    predicted = history[0].total;
  } else if (n >= 2) {
    const xs = history.map((_, i) => i);
    const ys = history.map((h) => h.total);
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    const denom = xs.reduce((a, x) => a + (x - mx) ** 2, 0) || 1;
    const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / denom;
    predicted = Math.max(0, my + slope * (n - mx));
    const rel = my ? slope / my : 0;
    trend = rel > 0.03 ? 'up' : rel < -0.03 ? 'down' : 'flat';
  }

  const [[expected]] = await pool.execute(
    `SELECT COALESCE(SUM(c.monthly_fee), 0) AS total FROM customers c WHERE c.status = 'active'`
  );

  return {
    history,
    projectedThisMonth: Math.round(predicted),
    expectedRecurring: Number(expected.total),
    trend,
    monthsOfData: n,
  };
}

module.exports = { getChurnRisks, getRevenueForecast };
