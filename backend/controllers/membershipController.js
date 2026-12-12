const pool = require('../config/db');
const { formatLocalDate, todayLocal } = require('../utils/feeHelper');
const { resumeExpiredFreezes } = require('../services/membership');

const MAX_FREEZE_DAYS = 90;

exports.listFreezes = async (req, res) => {
  try {
    await resumeExpiredFreezes();
    const [rows] = await pool.execute(
      `SELECT f.id, f.customer_id, f.start_date, f.end_date, f.reason, c.name, c.customer_code
       FROM membership_freezes f JOIN customers c ON c.id = f.customer_id
       WHERE f.ended_at IS NULL ORDER BY f.end_date ASC`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('List freezes error:', error);
    res.status(500).json({ success: false, message: 'Failed to load frozen memberships.' });
  }
};

exports.freeze = async (req, res) => {
  try {
    const days = parseInt(req.body.days, 10);
    if (!Number.isInteger(days) || days < 1 || days > MAX_FREEZE_DAYS) {
      return res.status(400).json({ success: false, message: `Freeze length must be 1-${MAX_FREEZE_DAYS} days.` });
    }
    const [customers] = await pool.execute('SELECT id, status FROM customers WHERE id = ?', [req.params.customerId]);
    if (!customers.length) return res.status(404).json({ success: false, message: 'Member not found.' });
    if (customers[0].status !== 'active') return res.status(400).json({ success: false, message: 'Only active members can be frozen.' });

    const start = todayLocal();
    const end = new Date(start); end.setDate(end.getDate() + days);
    const s = formatLocalDate(start); const e = formatLocalDate(end);
    const reason = req.body.reason ? String(req.body.reason).slice(0, 255) : null;

    await pool.execute(
      'INSERT INTO membership_freezes (customer_id, start_date, end_date, reason, created_by) VALUES (?, ?, ?, ?, ?)',
      [customers[0].id, s, e, reason, req.admin.id]
    );
    await pool.execute("UPDATE customers SET status = 'suspended' WHERE id = ?", [customers[0].id]);
    // Fees that would fall due during the freeze are waived; amounts already overdue stay owed.
    const [waived] = await pool.execute(
      "UPDATE fee_records SET status = 'waived' WHERE customer_id = ? AND status = 'pending' AND due_date BETWEEN ? AND ?",
      [customers[0].id, s, e]
    );
    res.status(201).json({ success: true, message: `Membership frozen until ${e}.`, data: { start_date: s, end_date: e, waivedFees: waived.affectedRows } });
  } catch (error) {
    console.error('Freeze error:', error);
    res.status(500).json({ success: false, message: 'Failed to freeze membership.' });
  }
};

exports.unfreeze = async (req, res) => {
  try {
    const [ended] = await pool.execute('UPDATE membership_freezes SET ended_at = NOW() WHERE customer_id = ? AND ended_at IS NULL', [req.params.customerId]);
    if (!ended.affectedRows) return res.status(400).json({ success: false, message: 'This member is not frozen.' });
    await pool.execute("UPDATE customers SET status = 'active' WHERE id = ? AND status = 'suspended'", [req.params.customerId]);
    res.json({ success: true, message: 'Membership resumed.' });
  } catch (error) {
    console.error('Unfreeze error:', error);
    res.status(500).json({ success: false, message: 'Failed to resume membership.' });
  }
};

/** Move a member to another package. Already-due and paid fees are untouched; upcoming pending fees get the new price. */
exports.changePlan = async (req, res) => {
  try {
    const [pk] = await pool.execute('SELECT id, name, default_monthly_fee FROM package_types WHERE id = ? AND is_active = 1', [req.body.package_type_id]);
    if (!pk.length) return res.status(400).json({ success: false, message: 'Choose an active package.' });
    const fee = req.body.monthly_fee !== undefined && req.body.monthly_fee !== '' ? Number(req.body.monthly_fee) : Number(pk[0].default_monthly_fee);
    if (!Number.isFinite(fee) || fee < 0) return res.status(400).json({ success: false, message: 'Invalid monthly fee.' });

    const [r] = await pool.execute(
      'UPDATE customers SET package_type_id = ?, package_type_name = ?, monthly_fee = ? WHERE id = ?',
      [pk[0].id, pk[0].name, fee, req.params.customerId]
    );
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Member not found.' });

    const today = formatLocalDate(todayLocal());
    const [upd] = await pool.execute(
      "UPDATE fee_records SET amount = ? WHERE customer_id = ? AND status = 'pending' AND due_date >= ?",
      [fee, req.params.customerId, today]
    );
    res.json({ success: true, message: `Plan changed to ${pk[0].name}.`, data: { package: pk[0].name, monthly_fee: fee, updatedFees: upd.affectedRows } });
  } catch (error) {
    console.error('Change plan error:', error);
    res.status(500).json({ success: false, message: 'Failed to change plan.' });
  }
};
