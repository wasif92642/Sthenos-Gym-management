const pool = require('../config/db');
const { formatLocalDate, todayLocal, parseLocalDate } = require('../utils/feeHelper');

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

function validateClass(b, partial = false) {
  const out = {};
  if (b.name !== undefined || !partial) {
    const name = String(b.name || '').trim().slice(0, 100);
    if (!name) return { error: 'Class name is required.' };
    out.name = name;
  }
  if (b.trainer !== undefined) out.trainer = b.trainer ? String(b.trainer).trim().slice(0, 100) : null;
  if (b.weekday !== undefined || !partial) {
    const w = Number(b.weekday);
    if (!Number.isInteger(w) || w < 0 || w > 6) return { error: 'Weekday must be 0 (Sunday) to 6 (Saturday).' };
    out.weekday = w;
  }
  if (b.start_time !== undefined || !partial) {
    if (!TIME_RE.test(String(b.start_time))) return { error: 'Start time must look like 18:30.' };
    out.start_time = String(b.start_time).length === 5 ? `${b.start_time}:00` : b.start_time;
  }
  if (b.duration_min !== undefined) {
    const d = Number(b.duration_min);
    if (!Number.isInteger(d) || d < 10 || d > 300) return { error: 'Duration must be 10-300 minutes.' };
    out.duration_min = d;
  }
  if (b.capacity !== undefined) {
    const c = Number(b.capacity);
    if (!Number.isInteger(c) || c < 1 || c > 500) return { error: 'Capacity must be 1-500.' };
    out.capacity = c;
  }
  if (b.is_active !== undefined) out.is_active = b.is_active ? 1 : 0;
  return { value: out };
}

exports.create = async (req, res) => {
  try {
    const { error, value } = validateClass(req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    const cols = Object.keys(value);
    const [r] = await pool.execute(`INSERT INTO classes (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(value));
    res.status(201).json({ success: true, data: { id: r.insertId, ...value } });
  } catch (e) {
    console.error('Class create error:', e);
    res.status(500).json({ success: false, message: 'Failed to create class.' });
  }
};

exports.update = async (req, res) => {
  try {
    const { error, value } = validateClass(req.body, true);
    if (error) return res.status(400).json({ success: false, message: error });
    const cols = Object.keys(value);
    if (!cols.length) return res.status(400).json({ success: false, message: 'Nothing to update.' });
    const [r] = await pool.execute(`UPDATE classes SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...Object.values(value), req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Class not found.' });
    res.json({ success: true });
  } catch (e) {
    console.error('Class update error:', e);
    res.status(500).json({ success: false, message: 'Failed to update class.' });
  }
};

/** The next 7 days of sessions with booked counts. */
exports.schedule = async (req, res) => {
  try {
    const from = req.query.from ? parseLocalDate(req.query.from) : todayLocal();
    if (!from) return res.status(400).json({ success: false, message: 'Invalid date.' });
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(from); d.setDate(d.getDate() + i); return d; });

    const [classes] = await pool.execute('SELECT * FROM classes WHERE is_active = 1 ORDER BY start_time');
    const [counts] = await pool.execute(
      "SELECT class_id, session_date, COUNT(*) AS booked FROM class_bookings WHERE status <> 'cancelled' AND session_date BETWEEN ? AND ? GROUP BY class_id, session_date",
      [formatLocalDate(days[0]), formatLocalDate(days[6])]
    );
    const key = (id, d) => `${id}|${formatLocalDate(parseLocalDate(d))}`;
    const booked = new Map(counts.map((r) => [key(r.class_id, r.session_date), Number(r.booked)]));

    const sessions = [];
    for (const d of days) {
      for (const c of classes.filter((x) => x.weekday === d.getDay())) {
        const date = formatLocalDate(d);
        sessions.push({ class_id: c.id, date, name: c.name, trainer: c.trainer, start_time: String(c.start_time).slice(0, 5), duration_min: c.duration_min, capacity: c.capacity, booked: booked.get(`${c.id}|${date}`) || 0 });
      }
    }
    res.json({ success: true, data: { classes, sessions } });
  } catch (e) {
    console.error('Schedule error:', e);
    res.status(500).json({ success: false, message: 'Failed to load the schedule.' });
  }
};

exports.listBookings = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT b.id, b.status, b.session_date, c.id AS customer_id, c.name, c.customer_code
       FROM class_bookings b JOIN customers c ON c.id = b.customer_id
       WHERE b.class_id = ? AND b.session_date = ? AND b.status <> 'cancelled' ORDER BY b.id`,
      [req.params.id, req.query.date]
    );
    res.json({ success: true, data: rows });
  } catch (e) {
    console.error('Bookings error:', e);
    res.status(500).json({ success: false, message: 'Failed to load bookings.' });
  }
};

exports.book = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const date = parseLocalDate(req.body.session_date);
    if (!date) return res.status(400).json({ success: false, message: 'Choose a valid date.' });
    if (date < todayLocal()) return res.status(400).json({ success: false, message: 'That session is in the past.' });

    await conn.beginTransaction();
    const [[cls]] = await conn.query('SELECT * FROM classes WHERE id = ? AND is_active = 1 FOR UPDATE', [req.params.id]);
    if (!cls) { await conn.rollback(); return res.status(404).json({ success: false, message: 'Class not found.' }); }
    if (date.getDay() !== cls.weekday) { await conn.rollback(); return res.status(400).json({ success: false, message: 'This class does not run on that day.' }); }

    const [[member]] = await conn.query('SELECT id, status FROM customers WHERE id = ?', [req.body.customer_id]);
    if (!member) { await conn.rollback(); return res.status(404).json({ success: false, message: 'Member not found.' }); }
    if (member.status !== 'active') { await conn.rollback(); return res.status(403).json({ success: false, message: 'Only active members can book classes.' }); }

    const sd = formatLocalDate(date);
    const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM class_bookings WHERE class_id = ? AND session_date = ? AND status <> 'cancelled'", [cls.id, sd]);
    if (Number(n) >= cls.capacity) { await conn.rollback(); return res.status(409).json({ success: false, message: 'This session is full.' }); }

    const [existing] = await conn.query('SELECT id, status FROM class_bookings WHERE class_id = ? AND customer_id = ? AND session_date = ?', [cls.id, member.id, sd]);
    if (existing.length && existing[0].status !== 'cancelled') { await conn.rollback(); return res.status(409).json({ success: false, message: 'Already booked.' }); }
    if (existing.length) await conn.query("UPDATE class_bookings SET status = 'booked' WHERE id = ?", [existing[0].id]);
    else await conn.query('INSERT INTO class_bookings (class_id, customer_id, session_date) VALUES (?, ?, ?)', [cls.id, member.id, sd]);

    await conn.commit();
    res.status(201).json({ success: true, message: 'Booked.' });
  } catch (e) {
    await conn.rollback().catch(() => {});
    console.error('Book error:', e);
    res.status(500).json({ success: false, message: 'Failed to book.' });
  } finally {
    conn.release();
  }
};

exports.setBookingStatus = (status) => async (req, res) => {
  const [r] = await pool.execute('UPDATE class_bookings SET status = ? WHERE id = ?', [status, req.params.id]);
  if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Booking not found.' });
  res.json({ success: true });
};
