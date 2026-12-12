const bcrypt = require('bcryptjs');
const pool = require('../config/db');

const ROLES = ['super_admin', 'admin', 'staff'];

exports.list = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, username, email, full_name, role, is_active, totp_enabled, (locked_until IS NOT NULL AND locked_until > NOW()) AS is_locked, last_login_at, created_at FROM admins ORDER BY created_at ASC'
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load staff.' });
  }
};

exports.create = async (req, res) => {
  try {
    const { username, email, full_name, role, password } = req.body;
    if (!username || !email || !full_name || !password) {
      return res.status(400).json({ success: false, message: 'All fields are required.' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
    }
    if (!ROLES.includes(role)) return res.status(400).json({ success: false, message: 'Invalid role.' });

    const [exists] = await pool.execute('SELECT id FROM admins WHERE username = ? OR email = ?', [username, email]);
    if (exists.length) return res.status(409).json({ success: false, message: 'Username or email already in use.' });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.execute(
      'INSERT INTO admins (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)',
      [String(username).trim(), String(email).trim(), hash, String(full_name).trim(), role]
    );
    res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    console.error('Staff create error:', error);
    res.status(500).json({ success: false, message: 'Failed to create account.' });
  }
};

exports.update = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { role, is_active, password, full_name } = req.body;
    const isSelf = id === req.admin.id;

    if (isSelf && (is_active === false || is_active === 0 || (role && role !== req.admin.role))) {
      return res.status(400).json({ success: false, message: "You can't deactivate or change the role of your own account." });
    }

    const sets = []; const params = [];
    if (role !== undefined) {
      if (!ROLES.includes(role)) return res.status(400).json({ success: false, message: 'Invalid role.' });
      sets.push('role = ?'); params.push(role);
    }
    if (is_active !== undefined) { sets.push('is_active = ?'); params.push(is_active ? 1 : 0); }
    if (full_name) { sets.push('full_name = ?'); params.push(String(full_name).trim()); }
    if (req.body.unlock) { sets.push('locked_until = NULL', 'failed_attempts = 0'); }
    if (req.body.reset_2fa) { sets.push('totp_enabled = 0', 'totp_secret_enc = NULL'); }
    if (password) {
      if (String(password).length < 8) {
        return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
      }
      sets.push('password_hash = ?'); params.push(await bcrypt.hash(password, 10));
    }
    if (!sets.length) return res.status(400).json({ success: false, message: 'Nothing to update.' });

    params.push(id);
    const [result] = await pool.execute(`UPDATE admins SET ${sets.join(', ')} WHERE id = ?`, params);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Account not found.' });
    res.json({ success: true });
  } catch (error) {
    console.error('Staff update error:', error);
    res.status(500).json({ success: false, message: 'Failed to update account.' });
  }
};
