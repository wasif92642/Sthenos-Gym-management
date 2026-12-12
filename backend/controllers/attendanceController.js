const pool = require('../config/db');

function dayRange(dateStr) {
  const base = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? new Date(`${dateStr}T00:00:00`)
    : new Date();
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

// POST /attendance/check-in  { customer_id } or { code }
exports.checkIn = async (req, res) => {
  try {
    const { customer_id, code } = req.body;
    let rows;
    if (customer_id) {
      [rows] = await pool.execute('SELECT * FROM customers WHERE id = ?', [customer_id]);
    } else if (code) {
      [rows] = await pool.execute(
        'SELECT * FROM customers WHERE customer_code = ? OR phone = ? OR cnic = ? LIMIT 1',
        [String(code).trim(), String(code).trim(), String(code).trim()]
      );
    } else {
      return res.status(400).json({ success: false, message: 'Member code or id is required.' });
    }
    if (!rows.length) return res.status(404).json({ success: false, message: 'Member not found.' });

    const member = rows[0];
    if (member.status !== 'active') {
      return res.status(403).json({
        success: false,
        code: 'MEMBER_NOT_ACTIVE',
        message: `${member.name} is ${member.status}. Check-in not allowed.`,
      });
    }

    const [open] = await pool.execute(
      'SELECT id FROM attendance WHERE customer_id = ? AND check_out IS NULL', [member.id]
    );
    if (open.length) {
      return res.status(409).json({ success: false, message: `${member.name} is already checked in.` });
    }

    const now = new Date();
    const [result] = await pool.execute(
      'INSERT INTO attendance (customer_id, check_in, method, marked_by) VALUES (?, ?, ?, ?)',
      [member.id, now, code ? 'code' : 'manual', req.admin.id]
    );
    const [[overdue]] = await pool.execute(
      "SELECT COUNT(*) AS count, COALESCE(SUM(amount),0) AS total FROM fee_records WHERE customer_id = ? AND status = 'overdue'",
      [member.id]
    );

    res.status(201).json({
      success: true,
      data: {
        id: result.insertId,
        member: {
          id: member.id, name: member.name, customer_code: member.customer_code,
          photo_path: member.photo_path, package_type_name: member.package_type_name,
        },
        overdueCount: Number(overdue.count),
        overdueTotal: Number(overdue.total),
      },
    });
  } catch (error) {
    console.error('Check-in error:', error);
    res.status(500).json({ success: false, message: 'Check-in failed.' });
  }
};

exports.checkOut = async (req, res) => {
  try {
    const [result] = await pool.execute(
      'UPDATE attendance SET check_out = ? WHERE id = ? AND check_out IS NULL',
      [new Date(), req.params.id]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: 'No open check-in found.' });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Check-out failed.' });
  }
};

// GET /attendance?date=YYYY-MM-DD&customerId=
exports.list = async (req, res) => {
  try {
    const params = [];
    let where = ' WHERE 1=1';
    if (req.query.customerId) {
      where += ' AND a.customer_id = ?';
      params.push(req.query.customerId);
    } else {
      const { start, end } = dayRange(req.query.date);
      where += ' AND a.check_in >= ? AND a.check_in < ?';
      params.push(start, end);
    }
    const [rows] = await pool.execute(
      `SELECT a.id, a.customer_id, a.check_in, a.check_out, a.method,
              c.name, c.customer_code, c.photo_path, c.package_type_name
       FROM attendance a JOIN customers c ON c.id = a.customer_id
       ${where} ORDER BY a.check_in DESC LIMIT 300`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Attendance list error:', error);
    res.status(500).json({ success: false, message: 'Failed to load attendance.' });
  }
};

// GET /attendance/stats  – 14-day trend, peak hours (30d), today's numbers
exports.stats = async (req, res) => {
  try {
    const { start: todayStart, end: todayEnd } = dayRange();
    const from14 = new Date(todayStart); from14.setDate(from14.getDate() - 13);
    const from30 = new Date(todayStart); from30.setDate(from30.getDate() - 29);

    const [daily] = await pool.execute(
      `SELECT DATE_FORMAT(check_in, '%Y-%m-%d') AS day, COUNT(*) AS visits
       FROM attendance WHERE check_in >= ? AND check_in < ? GROUP BY day`,
      [from14, todayEnd]
    );
    const [hours] = await pool.execute(
      `SELECT HOUR(check_in) AS hour, COUNT(*) AS visits
       FROM attendance WHERE check_in >= ? AND check_in < ? GROUP BY hour ORDER BY hour`,
      [from30, todayEnd]
    );
    const [[today]] = await pool.execute(
      `SELECT COUNT(*) AS visits, SUM(check_out IS NULL) AS inside
       FROM attendance WHERE check_in >= ? AND check_in < ?`,
      [todayStart, todayEnd]
    );

    const map = Object.fromEntries(daily.map((d) => [d.day, Number(d.visits)]));
    const trend = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(todayStart); d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      trend.push({ day: key, visits: map[key] || 0 });
    }

    res.json({
      success: true,
      data: {
        today: { visits: Number(today.visits), inside: Number(today.inside || 0) },
        trend,
        hours: hours.map((h) => ({ hour: Number(h.hour), visits: Number(h.visits) })),
      },
    });
  } catch (error) {
    console.error('Attendance stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to load stats.' });
  }
};
