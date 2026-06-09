const pool = require('../config/db');
const { generateInvoicePDF } = require('../utils/pdfGenerator');
const { getDueAlerts, updateOverdueStatuses, syncAllActiveCustomerFees } = require('../utils/feeHelper');

function buildFeeRecordsWhere(filters = {}) {
  let where = ' WHERE 1=1';
  const params = [];

  if (filters.customerId) {
    where += ' AND fr.customer_id = ?';
    params.push(filters.customerId);
  }

  if (filters.status) {
    where += ' AND fr.status = ?';
    params.push(filters.status);
  }

  if (filters.pending) {
    where += " AND fr.status IN ('pending', 'overdue')";
  }

  if (filters.customerStatus) {
    where += ' AND c.status = ?';
    params.push(filters.customerStatus);
  }

  if (filters.paymentMethod) {
    where += ' AND fr.payment_method = ?';
    params.push(filters.paymentMethod);
  }

  if (filters.search) {
    where += ` AND (
      c.name LIKE ? OR c.phone LIKE ? OR c.cnic LIKE ? OR c.customer_code LIKE ?
      OR c.email LIKE ? OR c.package_type_name LIKE ? OR fr.notes LIKE ?
      OR fr.payment_method LIKE ? OR CAST(fr.amount AS CHAR) LIKE ?
      OR CAST(fr.paid_amount AS CHAR) LIKE ? OR CAST(fr.id AS CHAR) LIKE ?
    )`;
    const term = `%${filters.search}%`;
    params.push(term, term, term, term, term, term, term, term, term, term, term);
  }

  if (filters.name) {
    where += ' AND c.name LIKE ?';
    params.push(`%${filters.name}%`);
  }

  if (filters.phone) {
    where += ' AND c.phone LIKE ?';
    params.push(`%${filters.phone}%`);
  }

  if (filters.cnic) {
    where += ' AND c.cnic LIKE ?';
    params.push(`%${filters.cnic}%`);
  }

  if (filters.customerCode) {
    where += ' AND c.customer_code LIKE ?';
    params.push(`%${filters.customerCode}%`);
  }

  if (filters.packageType) {
    where += ' AND c.package_type_name LIKE ?';
    params.push(`%${filters.packageType}%`);
  }

  if (filters.dueDateFrom) {
    where += ' AND fr.due_date >= ?';
    params.push(filters.dueDateFrom);
  }

  if (filters.dueDateTo) {
    where += ' AND fr.due_date <= ?';
    params.push(filters.dueDateTo);
  }

  if (filters.feeMonthFrom) {
    where += ' AND fr.fee_month >= ?';
    params.push(filters.feeMonthFrom);
  }

  if (filters.feeMonthTo) {
    where += ' AND fr.fee_month <= ?';
    params.push(filters.feeMonthTo);
  }

  if (filters.paidDateFrom) {
    where += ' AND fr.paid_date >= ?';
    params.push(filters.paidDateFrom);
  }

  if (filters.paidDateTo) {
    where += ' AND fr.paid_date <= ?';
    params.push(`${filters.paidDateTo} 23:59:59`);
  }

  if (filters.amountMin !== undefined && filters.amountMin !== '') {
    where += ' AND fr.amount >= ?';
    params.push(parseFloat(filters.amountMin));
  }

  if (filters.amountMax !== undefined && filters.amountMax !== '') {
    where += ' AND fr.amount <= ?';
    params.push(parseFloat(filters.amountMax));
  }

  return { where, params };
}

function buildFeeRecordsQuery(filters = {}) {
  const { where, params } = buildFeeRecordsWhere(filters);

  const sortField = {
    due_date: 'fr.due_date',
    fee_month: 'fr.fee_month',
    name: 'c.name',
    amount: 'fr.amount',
    paid_date: 'fr.paid_date',
    status: 'fr.status',
    customer_code: 'c.customer_code',
  }[filters.sortBy] || 'fr.due_date';

  const sortOrder = filters.sortOrder === 'desc' ? 'DESC' : 'ASC';

  let query = `
    SELECT fr.*, c.name, c.phone, c.customer_code, c.cnic, c.email,
           c.monthly_fee, c.package_type_name, c.status as customer_status
    FROM fee_records fr
    JOIN customers c ON fr.customer_id = c.id
    ${where}
    ORDER BY ${sortField} ${sortOrder}, c.name ASC
  `;

  const limit = parseInt(filters.limit, 10);
  if (limit > 0) {
    query += ' LIMIT ?';
    params.push(Math.min(limit, 500));
    const offset = parseInt(filters.offset, 10);
    if (offset > 0) {
      query += ' OFFSET ?';
      params.push(offset);
    }
  }

  return { query, params };
}

async function getFeeRecordsSummary(filters = {}) {
  const { where, params } = buildFeeRecordsWhere(filters);
  const [[summary]] = await pool.execute(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN fr.status = 'pending' THEN 1 ELSE 0 END) as pending_count,
       SUM(CASE WHEN fr.status = 'overdue' THEN 1 ELSE 0 END) as overdue_count,
       SUM(CASE WHEN fr.status = 'paid' THEN 1 ELSE 0 END) as paid_count,
       COALESCE(SUM(CASE WHEN fr.status IN ('pending', 'overdue') THEN fr.amount ELSE 0 END), 0) as outstanding_total,
       COALESCE(SUM(CASE WHEN fr.status = 'paid' THEN COALESCE(fr.paid_amount, fr.amount) ELSE 0 END), 0) as collected_total
     FROM fee_records fr
     JOIN customers c ON fr.customer_id = c.id
     ${where}`,
    params
  );
  return summary;
}

function parseFeeRecordFilters(query) {
  return {
    customerId: query.customerId,
    status: query.status,
    pending: query.pending === 'true',
    search: query.search?.trim() || '',
    name: query.name?.trim() || '',
    phone: query.phone?.trim() || '',
    cnic: query.cnic?.trim() || '',
    customerCode: query.customerCode?.trim() || '',
    packageType: query.packageType?.trim() || '',
    paymentMethod: query.paymentMethod || '',
    customerStatus: query.customerStatus || '',
    dueDateFrom: query.dueDateFrom || '',
    dueDateTo: query.dueDateTo || '',
    feeMonthFrom: query.feeMonthFrom || '',
    feeMonthTo: query.feeMonthTo || '',
    paidDateFrom: query.paidDateFrom || '',
    paidDateTo: query.paidDateTo || '',
    amountMin: query.amountMin ?? '',
    amountMax: query.amountMax ?? '',
    sortBy: query.sortBy || 'due_date',
    sortOrder: query.sortOrder || 'asc',
    limit: query.limit,
    offset: query.offset,
  };
}

exports.syncFees = async (req, res) => {
  try {
    await syncAllActiveCustomerFees();
    const alerts = await getDueAlerts({ sync: false });
    res.json({ success: true, message: 'Fee records synced.', data: alerts });
  } catch (error) {
    console.error('Sync fees error:', error);
    res.status(500).json({ success: false, message: 'Failed to sync fees.' });
  }
};

exports.getFeeRecords = async (req, res) => {
  try {
    const sync = req.query.sync === 'true';
    if (sync) {
      await syncAllActiveCustomerFees();
    } else {
      await updateOverdueStatuses();
    }

    const filters = parseFeeRecordFilters(req.query);
    const { query, params } = buildFeeRecordsQuery(filters);
    const [records] = await pool.execute(query, params);
    const summary = await getFeeRecordsSummary(filters);

    res.json({
      success: true,
      data: records,
      count: records.length,
      summary: {
        total: Number(summary.total) || 0,
        pendingCount: Number(summary.pending_count) || 0,
        overdueCount: Number(summary.overdue_count) || 0,
        paidCount: Number(summary.paid_count) || 0,
        outstandingTotal: Number(summary.outstanding_total) || 0,
        collectedTotal: Number(summary.collected_total) || 0,
      },
    });
  } catch (error) {
    console.error('Get fees error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch fee records.' });
  }
};

exports.markFeePaid = async (req, res) => {
  try {
    const { id } = req.params;
    const { payment_method, paid_amount, notes, invoice_size } = req.body;

    const [fees] = await pool.execute(
      `SELECT fr.*, c.*
       FROM fee_records fr
       JOIN customers c ON fr.customer_id = c.id
       WHERE fr.id = ?`,
      [id]
    );

    if (!fees.length) {
      return res.status(404).json({ success: false, message: 'Fee record not found.' });
    }

    const fee = fees[0];
    const paidAmt = paid_amount || fee.amount;
    const paidDate = new Date();

    const pdfResult = await generateInvoicePDF(
      { ...fee, paid_amount: paidAmt, payment_method: payment_method || 'cash' },
      fee,
      invoice_size || '4inch'
    );

    await pool.execute(
      `UPDATE fee_records SET
       status = 'paid', paid_date = ?, paid_amount = ?,
       payment_method = ?, invoice_path = ?, notes = ?, marked_by = ?
       WHERE id = ?`,
      [
        paidDate, paidAmt, payment_method || 'cash',
        pdfResult.filepath, notes || null, req.admin.id, id,
      ]
    );

    await pool.execute(
      'INSERT INTO alerts (customer_id, fee_record_id, alert_type, message) VALUES (?, ?, ?, ?)',
      [fee.customer_id, id, 'payment_received', `Payment received from ${fee.name} - PKR ${paidAmt}`]
    );

    const [updated] = await pool.execute('SELECT * FROM fee_records WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Fee marked as paid. Invoice generated.',
      data: updated[0],
      invoicePath: pdfResult.filepath,
      customer: {
        name: fee.name,
        customer_code: fee.customer_code,
        cnic: fee.cnic,
        phone: fee.phone,
      },
    });
  } catch (error) {
    console.error('Mark paid error:', error);
    res.status(500).json({ success: false, message: 'Failed to process payment.' });
  }
};

exports.reprintInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const { invoice_size } = req.body;

    const [fees] = await pool.execute(
      `SELECT fr.*, c.*
       FROM fee_records fr
       JOIN customers c ON fr.customer_id = c.id
       WHERE fr.id = ? AND fr.status = 'paid'`,
      [id]
    );

    if (!fees.length) {
      return res.status(404).json({ success: false, message: 'Paid fee record not found.' });
    }

    const fee = fees[0];
    const pdfResult = await generateInvoicePDF(fee, fee, invoice_size || '4inch');

    await pool.execute('UPDATE fee_records SET invoice_path = ? WHERE id = ?', [pdfResult.filepath, id]);

    res.json({
      success: true,
      message: 'Invoice regenerated.',
      data: { ...fee, invoice_path: pdfResult.filepath },
      invoicePath: pdfResult.filepath,
      customer: {
        name: fee.name,
        customer_code: fee.customer_code,
        cnic: fee.cnic,
        phone: fee.phone,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to regenerate invoice.' });
  }
};

exports.getPendingFees = async (req, res) => {
  try {
    const [records] = await pool.execute(
      `SELECT fr.*, c.name, c.phone, c.customer_code, c.cnic
       FROM fee_records fr
       JOIN customers c ON fr.customer_id = c.id
       WHERE fr.status IN ('pending', 'overdue') AND c.status = 'active'
       ORDER BY
         CASE fr.status WHEN 'overdue' THEN 0 ELSE 1 END,
         fr.due_date ASC`
    );
    res.json({ success: true, data: records });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch pending fees.' });
  }
};

exports.getDueAlerts = async (req, res) => {
  try {
    const sync = req.query.sync !== 'false';
    const alerts = await getDueAlerts({ sync });
    res.json({ success: true, data: alerts });
  } catch (error) {
    console.error('Due alerts error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch alerts.' });
  }
};

exports.getAlerts = async (req, res) => {
  try {
    const [alerts] = await pool.execute(
      `SELECT a.*, c.name, c.customer_code
       FROM alerts a
       JOIN customers c ON a.customer_id = c.id
       ORDER BY a.created_at DESC
       LIMIT 50`
    );
    res.json({ success: true, data: alerts });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch alerts.' });
  }
};

exports.markAlertRead = async (req, res) => {
  try {
    await pool.execute('UPDATE alerts SET is_read = 1 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Alert marked as read.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update alert.' });
  }
};

exports.getDashboardStats = async (req, res) => {
  try {
    await syncAllActiveCustomerFees();

    const [[activeCount]] = await pool.execute(
      "SELECT COUNT(*) as count FROM customers WHERE status = 'active'"
    );
    const [[inactiveCount]] = await pool.execute(
      "SELECT COUNT(*) as count FROM customers WHERE status = 'inactive'"
    );
    const [[suspendedCount]] = await pool.execute(
      "SELECT COUNT(*) as count FROM customers WHERE status = 'suspended'"
    );
    const [[pendingFees]] = await pool.execute(
      "SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total FROM fee_records WHERE status = 'pending'"
    );
    const [[overdueFees]] = await pool.execute(
      "SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total FROM fee_records WHERE status = 'overdue'"
    );
    const [[paidThisMonth]] = await pool.execute(
      `SELECT COUNT(*) as count, COALESCE(SUM(paid_amount), 0) as total
       FROM fee_records
       WHERE status = 'paid' AND MONTH(paid_date) = MONTH(CURRENT_DATE())
       AND YEAR(paid_date) = YEAR(CURRENT_DATE())`
    );
    const [[paidLastMonth]] = await pool.execute(
      `SELECT COUNT(*) as count, COALESCE(SUM(paid_amount), 0) as total
       FROM fee_records
       WHERE status = 'paid'
       AND MONTH(paid_date) = MONTH(DATE_SUB(CURRENT_DATE(), INTERVAL 1 MONTH))
       AND YEAR(paid_date) = YEAR(DATE_SUB(CURRENT_DATE(), INTERVAL 1 MONTH))`
    );
    const [[collectedToday]] = await pool.execute(
      `SELECT COUNT(*) as count, COALESCE(SUM(paid_amount), 0) as total
       FROM fee_records
       WHERE status = 'paid' AND DATE(paid_date) = CURRENT_DATE()`
    );
    const [[newThisMonth]] = await pool.execute(
      `SELECT COUNT(*) as count FROM customers
       WHERE MONTH(registration_date) = MONTH(CURRENT_DATE())
       AND YEAR(registration_date) = YEAR(CURRENT_DATE())`
    );

    const [monthlyTrend] = await pool.execute(
      `SELECT DATE_FORMAT(paid_date, '%Y-%m') as month,
              COUNT(*) as payment_count,
              COALESCE(SUM(paid_amount), 0) as total
       FROM fee_records
       WHERE status = 'paid'
         AND paid_date >= DATE_SUB(DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
       GROUP BY DATE_FORMAT(paid_date, '%Y-%m')
       ORDER BY month ASC`
    );

    const [packageBreakdown] = await pool.execute(
      `SELECT COALESCE(NULLIF(c.package_type_name, ''), 'Unassigned') as package_name,
              COUNT(*) as member_count,
              COALESCE(SUM(c.monthly_fee), 0) as monthly_revenue
       FROM customers c
       WHERE c.status = 'active'
       GROUP BY COALESCE(NULLIF(c.package_type_name, ''), 'Unassigned')
       ORDER BY member_count DESC
       LIMIT 6`
    );

    const [recentPayments] = await pool.execute(
      `SELECT fr.id, fr.paid_amount, fr.paid_date, fr.payment_method, fr.amount,
              c.id as customer_id, c.name, c.customer_code
       FROM fee_records fr
       JOIN customers c ON fr.customer_id = c.id
       WHERE fr.status = 'paid'
       ORDER BY fr.paid_date DESC
       LIMIT 6`
    );

    const [recentRegistrations] = await pool.execute(
      `SELECT id, name, customer_code, package_type_name, registration_date, monthly_fee, status
       FROM customers
       ORDER BY created_at DESC
       LIMIT 6`
    );

    const dueAlerts = await getDueAlerts({ sync: false });

    const outstandingTotal = Number(pendingFees.total) + Number(overdueFees.total);
    const collectedThisMonth = Number(paidThisMonth.total);
    const collectedLastMonth = Number(paidLastMonth.total);
    const revenueChange = collectedLastMonth > 0
      ? Math.round(((collectedThisMonth - collectedLastMonth) / collectedLastMonth) * 100)
      : collectedThisMonth > 0 ? 100 : 0;

    const feeHealthDenom = collectedThisMonth + outstandingTotal;
    const collectionRate = feeHealthDenom > 0
      ? Math.round((collectedThisMonth / feeHealthDenom) * 100)
      : 100;

    res.json({
      success: true,
      data: {
        activeCustomers: activeCount.count,
        inactiveCustomers: inactiveCount.count,
        suspendedCustomers: suspendedCount.count,
        totalCustomers: activeCount.count + inactiveCount.count + suspendedCount.count,
        pendingFees: { count: pendingFees.count, total: pendingFees.total },
        overdueFees: { count: overdueFees.count, total: overdueFees.total },
        outstandingTotal,
        paidThisMonth: { count: paidThisMonth.count, total: paidThisMonth.total },
        paidLastMonth: { count: paidLastMonth.count, total: paidLastMonth.total },
        collectedToday: { count: collectedToday.count, total: collectedToday.total },
        revenueChangePercent: revenueChange,
        collectionRate,
        newRegistrationsThisMonth: newThisMonth.count,
        dueToday: dueAlerts.dueToday,
        overdue: dueAlerts.overdue,
        monthlyTrend,
        packageBreakdown,
        recentPayments,
        recentRegistrations,
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ success: false, message: 'Failed to load dashboard.' });
  }
};
