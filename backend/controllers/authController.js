const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { generateToken } = require('../config/jwt');

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    const [admins] = await pool.execute(
      'SELECT * FROM admins WHERE (username = ? OR email = ?) AND is_active = 1',
      [username, username]
    );

    if (!admins.length) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const admin = admins[0];
    const validPassword = await bcrypt.compare(password, admin.password_hash);

    if (!validPassword) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const token = generateToken({
      id: admin.id,
      username: admin.username,
      role: admin.role,
    });

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        admin: {
          id: admin.id,
          username: admin.username,
          email: admin.email,
          fullName: admin.full_name,
          role: admin.role,
        },
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error during login.' });
  }
};

exports.getProfile = async (req, res) => {
  res.json({
    success: true,
    data: {
      id: req.admin.id,
      username: req.admin.username,
      email: req.admin.email,
      fullName: req.admin.full_name,
      role: req.admin.role,
    },
  });
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const [admins] = await pool.execute('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
    const valid = await bcrypt.compare(currentPassword, admins[0].password_hash);

    if (!valid) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await pool.execute('UPDATE admins SET password_hash = ? WHERE id = ?', [hash, req.admin.id]);

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};
