const pool = require('../config/db');
const { generateInvoicePDF } = require('../utils/pdfGenerator');

/**
 * Marks a fee as paid, generates the receipt and raises a "payment received" alert.
 * Safe to call twice: only the first caller changes the row. Returns true if this call settled it.
 */
async function settleFee(feeId, { method = 'cash', amount, notes = null, adminId = null }) {
  const [rows] = await pool.execute(
    `SELECT fr.*, c.* FROM fee_records fr JOIN customers c ON fr.customer_id = c.id WHERE fr.id = ?`,
    [feeId]
  );
  if (!rows.length) return false;
  const fee = rows[0];
  const paidAmt = amount || fee.amount;

  const pdf = await generateInvoicePDF({ ...fee, paid_amount: paidAmt, payment_method: method }, fee, '4inch');
  const [result] = await pool.execute(
    `UPDATE fee_records SET status = 'paid', paid_date = NOW(), paid_amount = ?, payment_method = ?,
       invoice_path = ?, notes = ?, marked_by = ?
     WHERE id = ? AND status <> 'paid'`,
    [paidAmt, method, pdf.filepath, notes, adminId, feeId]
  );
  if (!result.affectedRows) return false;

  await pool.execute(
    'INSERT INTO alerts (customer_id, fee_record_id, alert_type, message) VALUES (?, ?, ?, ?)',
    [fee.customer_id, feeId, 'payment_received', `Payment received from ${fee.name} - ${paidAmt}`]
  );
  return true;
}

module.exports = { settleFee };
