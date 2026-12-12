const pool = require('../config/db');

const CATEGORIES = ['rent', 'salaries', 'utilities', 'equipment', 'maintenance', 'marketing', 'supplies', 'other'];

exports.list = async (req, res) => {
  try {
    const params = [];
    let where = ' WHERE 1=1';
    if (req.query.from) { where += ' AND expense_date >= ?'; params.push(req.query.from); }
    if (req.query.to) { where += ' AND expense_date <= ?'; params.push(req.query.to); }
    if (req.query.category) { where += ' AND category = ?'; params.push(req.query.category); }
    const [rows] = await pool.execute(
      `SELECT * FROM expenses ${where} ORDER BY expense_date DESC, id DESC LIMIT 500`, params
    );
    res.json({ success: true, data: rows, categories: CATEGORIES });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load expenses.' });
  }
};

exports.create = async (req, res) => {
  try {
    const { category, description, amount, expense_date, payment_method } = req.body;
    const amt = Number(amount);
    if (!CATEGORIES.includes(category)) return res.status(400).json({ success: false, message: 'Invalid category.' });
    if (!(amt > 0)) return res.status(400).json({ success: false, message: 'Amount must be greater than zero.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(expense_date || ''))) {
      return res.status(400).json({ success: false, message: 'A valid date is required.' });
    }
    const method = ['cash', 'card', 'bank_transfer', 'other'].includes(payment_method) ? payment_method : 'cash';
    const [result] = await pool.execute(
      `INSERT INTO expenses (category, description, amount, expense_date, payment_method, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [category, String(description || '').slice(0, 255), amt, expense_date, method, req.admin.id]
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    console.error('Expense create error:', error);
    res.status(500).json({ success: false, message: 'Failed to save expense.' });
  }
};

exports.remove = async (req, res) => {
  try {
    await pool.execute('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete expense.' });
  }
};

// Income vs expenses for the last 6 months + category split for current month
exports.summary = async (req, res) => {
  try {
    const [income] = await pool.execute(
      `SELECT DATE_FORMAT(paid_date, '%Y-%m') AS month, COALESCE(SUM(paid_amount), 0) AS total
       FROM fee_records
       WHERE status = 'paid' AND paid_date >= DATE_SUB(DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
       GROUP BY month`
    );
    const [spend] = await pool.execute(
      `SELECT DATE_FORMAT(expense_date, '%Y-%m') AS month, COALESCE(SUM(amount), 0) AS total
       FROM expenses
       WHERE expense_date >= DATE_SUB(DATE_FORMAT(CURRENT_DATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
       GROUP BY month`
    );
    const [byCategory] = await pool.execute(
      `SELECT category, COALESCE(SUM(amount), 0) AS total FROM expenses
       WHERE YEAR(expense_date) = YEAR(CURRENT_DATE()) AND MONTH(expense_date) = MONTH(CURRENT_DATE())
       GROUP BY category ORDER BY total DESC`
    );

    const inMap = Object.fromEntries(income.map((r) => [r.month, Number(r.total)]));
    const outMap = Object.fromEntries(spend.map((r) => [r.month, Number(r.total)]));
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const inc = inMap[key] || 0;
      const exp = outMap[key] || 0;
      months.push({ month: key, income: inc, expenses: exp, net: inc - exp });
    }

    res.json({
      success: true,
      data: { months, byCategory: byCategory.map((c) => ({ category: c.category, total: Number(c.total) })) },
    });
  } catch (error) {
    console.error('Expense summary error:', error);
    res.status(500).json({ success: false, message: 'Failed to build summary.' });
  }
};
