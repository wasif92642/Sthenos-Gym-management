const pool = require('../config/db');

const STATUSES = ['new', 'contacted', 'trial', 'won', 'lost'];
const clean = (v, max) => (v === undefined || v === null || v === '' ? null : String(v).trim().slice(0, max));
const validDate = (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v);

exports.list = async (req, res) => {
  try {
    const params = []; let where = '';
    if (req.query.status && STATUSES.includes(req.query.status)) { where += ' AND status = ?'; params.push(req.query.status); }
    if (req.query.search) { where += ' AND (name LIKE ? OR phone LIKE ?)'; params.push(`%${req.query.search}%`, `%${req.query.search}%`); }
    const [rows] = await pool.execute(`SELECT *, DATE_FORMAT(follow_up_date, '%Y-%m-%d') AS follow_up_date FROM leads WHERE 1=1${where} ORDER BY (follow_up_date IS NULL), follow_up_date ASC, id DESC LIMIT 500`, params);
    const [counts] = await pool.execute('SELECT status, COUNT(*) AS c FROM leads GROUP BY status');
    res.json({ success: true, data: rows, counts: Object.fromEntries(counts.map((r) => [r.status, Number(r.c)])) });
  } catch (error) {
    console.error('Leads list error:', error);
    res.status(500).json({ success: false, message: 'Failed to load leads.' });
  }
};

exports.create = async (req, res) => {
  try {
    const name = clean(req.body.name, 120);
    if (!name) return res.status(400).json({ success: false, message: 'Name is required.' });
    const follow = clean(req.body.follow_up_date, 10);
    if (!validDate(follow)) return res.status(400).json({ success: false, message: 'Invalid follow-up date.' });
    const [r] = await pool.execute(
      'INSERT INTO leads (name, phone, email, source, interest, follow_up_date, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [name, clean(req.body.phone, 30), clean(req.body.email, 255), clean(req.body.source, 40), clean(req.body.interest, 100), follow, clean(req.body.notes, 2000), req.admin.id]
    );
    const [rows] = await pool.execute(`SELECT *, DATE_FORMAT(follow_up_date, '%Y-%m-%d') AS follow_up_date FROM leads WHERE id = ?`, [r.insertId]);
    res.status(201).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('Lead create error:', error);
    res.status(500).json({ success: false, message: 'Failed to save lead.' });
  }
};

exports.update = async (req, res) => {
  try {
    const sets = []; const params = [];
    const text = { name: 120, phone: 30, email: 255, source: 40, interest: 100, notes: 2000 };
    for (const [k, max] of Object.entries(text)) {
      if (req.body[k] !== undefined) {
        const v = clean(req.body[k], max);
        if (k === 'name' && !v) return res.status(400).json({ success: false, message: 'Name is required.' });
        sets.push(`${k} = ?`); params.push(v);
      }
    }
    if (req.body.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) return res.status(400).json({ success: false, message: 'Invalid status.' });
      sets.push('status = ?'); params.push(req.body.status);
    }
    if (req.body.follow_up_date !== undefined) {
      const f = clean(req.body.follow_up_date, 10);
      if (!validDate(f)) return res.status(400).json({ success: false, message: 'Invalid follow-up date.' });
      sets.push('follow_up_date = ?'); params.push(f);
    }
    if (!sets.length) return res.status(400).json({ success: false, message: 'Nothing to update.' });
    const [r] = await pool.execute(`UPDATE leads SET ${sets.join(', ')} WHERE id = ?`, [...params, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Lead not found.' });
    const [rows] = await pool.execute(`SELECT *, DATE_FORMAT(follow_up_date, '%Y-%m-%d') AS follow_up_date FROM leads WHERE id = ?`, [req.params.id]);
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('Lead update error:', error);
    res.status(500).json({ success: false, message: 'Failed to update lead.' });
  }
};

exports.remove = async (req, res) => {
  await pool.execute('DELETE FROM leads WHERE id = ?', [req.params.id]);
  res.json({ success: true });
};
