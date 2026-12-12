const pool = require('../config/db');

/** Normalize DB/API value to local midnight Date */
function parseLocalDate(dateStr) {
  if (!dateStr) return null;

  if (dateStr instanceof Date) {
    if (Number.isNaN(dateStr.getTime())) return null;
    return new Date(dateStr.getFullYear(), dateStr.getMonth(), dateStr.getDate());
  }

  const part = String(dateStr).split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(part)) {
    const [y, m, d] = part.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayLocal() {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return t;
}

async function generateCustomerCode() {
  const year = new Date().getFullYear().toString().slice(-2);
  const [rows] = await pool.execute(
    'SELECT customer_code FROM customers WHERE customer_code LIKE ? ORDER BY id DESC LIMIT 1',
    [`SG${year}%`]
  );

  let sequence = 1;
  if (rows.length) {
    const lastCode = rows[0].customer_code;
    const lastSeq = parseInt(lastCode.replace(`SG${year}`, ''), 10);
    if (!isNaN(lastSeq)) sequence = lastSeq + 1;
  }

  return `SG${year}${String(sequence).padStart(4, '0')}`;
}

function getCustomerFeeAnchorDate(customer) {
  return customer.fee_submission_date || customer.registration_date;
}

function getFeeDueDate(feeAnchorDate, feeMonth) {
  const anchor = parseLocalDate(feeAnchorDate);
  const month = parseLocalDate(feeMonth);
  if (!anchor || !month) return null;
  const dueDay = anchor.getDate();
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return new Date(month.getFullYear(), month.getMonth(), Math.min(dueDay, lastDay));
}

function getMonthsBetween(startDate, endDate) {
  const months = [];
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  if (!start || !end) return months;

  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  end.setDate(1);
  end.setHours(0, 0, 0, 0);

  const current = new Date(start);
  while (current <= end) {
    months.push(new Date(current));
    current.setMonth(current.getMonth() + 1);
  }
  return months;
}

function getFeeStatusForDueDate(dueDate) {
  const today = todayLocal();
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  if (due < today) return 'overdue';
  if (due.getTime() === today.getTime()) return 'pending'; // due today
  return 'pending';
}

async function generateFeeRecordsForCustomer(customerId) {
  const [customers] = await pool.execute('SELECT * FROM customers WHERE id = ?', [customerId]);
  if (!customers.length) return;

  const customer = customers[0];
  if (customer.status !== 'active') return;

  const anchorDate = getCustomerFeeAnchorDate(customer);
  const regDate = customer.registration_date;
  if (!parseLocalDate(regDate) || !parseLocalDate(anchorDate)) {
    console.warn(`Skipping fee sync for customer ${customerId}: invalid registration or fee submission date`);
    return;
  }

  const now = new Date();
  const endMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const months = getMonthsBetween(regDate, formatLocalDate(endMonth));

  if (!months.length) {
    const reg = parseLocalDate(regDate);
    months.push(new Date(reg.getFullYear(), reg.getMonth(), 1));
  }

  const [freezes] = await pool.execute(
    'SELECT start_date, end_date FROM membership_freezes WHERE customer_id = ?', [customerId]
  );
  const frozenOn = (d) => freezes.some((f) => {
    const s = parseLocalDate(f.start_date); const e = parseLocalDate(f.end_date);
    return s && e && d >= s && d <= e;
  });

  for (const month of months) {
    const feeMonth = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`;
    const dueDate = getFeeDueDate(anchorDate, feeMonth);
    if (!dueDate) continue;

    const status = frozenOn(dueDate) ? 'waived' : getFeeStatusForDueDate(dueDate);

    await pool.execute(
      `INSERT INTO fee_records (customer_id, fee_month, amount, due_date, status)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         amount = VALUES(amount),
         due_date = VALUES(due_date),
         status = IF(status IN ('paid', 'waived'), status, VALUES(status))`,
      [customerId, feeMonth, customer.monthly_fee, formatLocalDate(dueDate), status]
    );
  }
}

async function recalculateCustomerFeeDueDates(customerId) {
  const [customers] = await pool.execute('SELECT * FROM customers WHERE id = ?', [customerId]);
  if (!customers.length) return;

  const customer = customers[0];
  const anchorDate = getCustomerFeeAnchorDate(customer);

  const [records] = await pool.execute(
    "SELECT * FROM fee_records WHERE customer_id = ? AND status NOT IN ('paid', 'waived')",
    [customerId]
  );

  for (const record of records) {
    const dueDate = getFeeDueDate(anchorDate, record.fee_month);
    if (!dueDate) continue;
    const status = getFeeStatusForDueDate(dueDate);

    await pool.execute(
      'UPDATE fee_records SET due_date = ?, amount = ?, status = ? WHERE id = ?',
      [formatLocalDate(dueDate), customer.monthly_fee, status, record.id]
    );
  }
}

async function syncAllActiveCustomerFees() {
  const [customers] = await pool.execute(
    "SELECT id FROM customers WHERE status = 'active'"
  );
  for (const c of customers) {
    await generateFeeRecordsForCustomer(c.id);
    await recalculateCustomerFeeDueDates(c.id);
  }
  await updateOverdueStatuses();
}

async function updateOverdueStatuses() {
  const today = formatLocalDate(todayLocal());
  await pool.execute(
    `UPDATE fee_records SET status = 'overdue'
     WHERE status = 'pending' AND due_date < ?`,
    [today]
  );
}

async function getDueAlerts(options = {}) {
  const shouldSync = options.sync !== false;
  if (shouldSync) {
    await syncAllActiveCustomerFees();
  } else {
    await updateOverdueStatuses();
  }

  const today = formatLocalDate(todayLocal());

  const [dueToday] = await pool.execute(
    `SELECT fr.*, c.name, c.phone, c.customer_code, c.cnic,
            c.fee_submission_date, c.package_type_name, c.monthly_fee as customer_monthly_fee
     FROM fee_records fr
     JOIN customers c ON fr.customer_id = c.id
     WHERE fr.status = 'pending' AND fr.due_date = ? AND c.status = 'active'
     ORDER BY c.name`,
    [today]
  );

  const [overdue] = await pool.execute(
    `SELECT fr.*, c.name, c.phone, c.customer_code, c.cnic,
            c.fee_submission_date, c.package_type_name, c.monthly_fee as customer_monthly_fee
     FROM fee_records fr
     JOIN customers c ON fr.customer_id = c.id
     WHERE fr.status = 'overdue' AND c.status = 'active'
     ORDER BY fr.due_date ASC, c.name`,
    []
  );

  return { dueToday, overdue };
}

module.exports = {
  generateCustomerCode,
  parseLocalDate,
  formatLocalDate,
  todayLocal,
  getCustomerFeeAnchorDate,
  getFeeDueDate,
  generateFeeRecordsForCustomer,
  recalculateCustomerFeeDueDates,
  syncAllActiveCustomerFees,
  updateOverdueStatuses,
  getDueAlerts,
};
