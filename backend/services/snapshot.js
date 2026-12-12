const pool = require('../config/db');
const { getChurnRisks, getRevenueForecast } = require('../utils/analytics');

function startOfToday() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Aggregated, CNIC-free view of the gym used by chat, summaries and alerts. */
async function buildGymSnapshot(settings) {
  const [[members]] = await pool.execute(
    `SELECT COALESCE(SUM(status='active'),0) AS active, COALESCE(SUM(status='inactive'),0) AS inactive,
            COALESCE(SUM(status='suspended'),0) AS suspended, COUNT(*) AS total FROM customers`
  );
  const [[pending]] = await pool.execute(
    "SELECT COUNT(*) AS count, COALESCE(SUM(amount),0) AS total FROM fee_records WHERE status='pending'"
  );
  const [[overdue]] = await pool.execute(
    "SELECT COUNT(*) AS count, COALESCE(SUM(amount),0) AS total FROM fee_records WHERE status='overdue'"
  );
  const [[thisMonth]] = await pool.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(paid_amount),0) AS total FROM fee_records
     WHERE status='paid' AND YEAR(paid_date)=YEAR(CURRENT_DATE()) AND MONTH(paid_date)=MONTH(CURRENT_DATE())`
  );
  const [[collectedToday]] = await pool.execute(
    "SELECT COUNT(*) AS count, COALESCE(SUM(paid_amount),0) AS total FROM fee_records WHERE status='paid' AND DATE(paid_date)=CURRENT_DATE()"
  );
  const [[expensesMonth]] = await pool.execute(
    `SELECT COALESCE(SUM(amount),0) AS total FROM expenses
     WHERE YEAR(expense_date)=YEAR(CURRENT_DATE()) AND MONTH(expense_date)=MONTH(CURRENT_DATE())`
  );
  const today = startOfToday();
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  const week = new Date(today); week.setDate(week.getDate() - 6);
  const [[visitsToday]] = await pool.execute(
    'SELECT COUNT(*) AS visits FROM attendance WHERE check_in >= ? AND check_in < ?', [today, tomorrow]
  );
  const [[visitsWeek]] = await pool.execute(
    'SELECT COUNT(*) AS visits FROM attendance WHERE check_in >= ? AND check_in < ?', [week, tomorrow]
  );
  const [packages] = await pool.execute(
    `SELECT COALESCE(NULLIF(package_type_name,''),'Unassigned') AS package_name,
            COUNT(*) AS members, COALESCE(SUM(monthly_fee),0) AS monthly_revenue
     FROM customers WHERE status='active' GROUP BY package_name`
  );
  const [overdueList] = await pool.execute(
    `SELECT c.name, c.customer_code, fr.amount, fr.due_date
     FROM fee_records fr JOIN customers c ON c.id = fr.customer_id
     WHERE fr.status='overdue' AND c.status='active' ORDER BY fr.due_date ASC LIMIT 25`
  );
  const [signups] = await pool.execute(
    `SELECT DATE_FORMAT(registration_date,'%Y-%m') AS month, COUNT(*) AS count
     FROM customers WHERE registration_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 6 MONTH)
     GROUP BY month ORDER BY month`
  );
  const risks = (await getChurnRisks({ limit: 10 })).filter((r) => r.score >= 30);
  const forecast = await getRevenueForecast();

  return {
    gym: settings.gym_name,
    currency: settings.currency || 'PKR',
    today: new Date().toISOString().slice(0, 10),
    members, pending, overdue, thisMonth, collectedToday,
    expensesThisMonth: Number(expensesMonth.total),
    netThisMonth: Number(thisMonth.total) - Number(expensesMonth.total),
    attendance: { visitsToday: Number(visitsToday.visits), visitsLast7Days: Number(visitsWeek.visits) },
    packages, signups, overdueList, atRiskMembers: risks, revenueForecast: forecast,
  };
}

module.exports = { buildGymSnapshot };
