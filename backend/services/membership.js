const pool = require('../config/db');
const { formatLocalDate, todayLocal } = require('../utils/feeHelper');

/** Re-activates members whose freeze period has ended. Called by the automation tick and on demand. */
async function resumeExpiredFreezes() {
  const today = formatLocalDate(todayLocal());
  const [due] = await pool.execute('SELECT id, customer_id FROM membership_freezes WHERE ended_at IS NULL AND end_date < ?', [today]);
  for (const f of due) {
    await pool.execute('UPDATE membership_freezes SET ended_at = NOW() WHERE id = ?', [f.id]);
    const [open] = await pool.execute('SELECT 1 FROM membership_freezes WHERE customer_id = ? AND ended_at IS NULL LIMIT 1', [f.customer_id]);
    if (!open.length) await pool.execute("UPDATE customers SET status = 'active' WHERE id = ? AND status = 'suspended'", [f.customer_id]);
  }
  return due.length;
}

module.exports = { resumeExpiredFreezes };
