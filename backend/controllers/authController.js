const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { generateToken } = require('../config/jwt');
const { createBox } = require('../utils/secretBox');
const totp = require('../utils/totp');
const audit = require('../services/audit');

const totpBox = createBox('sthenos-totp');
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const MIN_PASSWORD = 8;

const publicAdmin = (a) => ({
  id: a.id, username: a.username, email: a.email, fullName: a.full_name, role: a.role,
  twoFactorEnabled: Boolean(a.totp_enabled),
});

async function logAuth(req, action, admin, username) {
  await audit.record({
    adminId: admin?.id || null, username: admin?.username || username || null,
    action, entity: 'auth', method: req.method, path: '/api/auth/login', ip: req.ip,
  });
}

async function registerFailure(admin) {
  const attempts = Number(admin.failed_attempts) + 1;
  if (attempts >= MAX_ATTEMPTS) {
    await pool.execute(
      'UPDATE admins SET failed_attempts = 0, locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id = ?',
      [LOCK_MINUTES, admin.id]
    );
    return true;
  }
  await pool.execute('UPDATE admins SET failed_attempts = ? WHERE id = ?', [attempts, admin.id]);
  return false;
}

exports.login = async (req, res) => {
  try {
    const { username, password, totp: totpCode } = req.body;

    const [admins] = await pool.execute(
      'SELECT * FROM admins WHERE (username = ? OR email = ?) AND is_active = 1',
      [username, username]
    );

    if (!admins.length) {
      // Same work as the real path so response time doesn't reveal valid usernames.
      await bcrypt.compare(String(password), '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
      await logAuth(req, 'auth.login_failed', null, username);
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const admin = admins[0];

    if (admin.locked_until && new Date(admin.locked_until) > new Date()) {
      const mins = Math.max(1, Math.ceil((new Date(admin.locked_until) - new Date()) / 60000));
      await logAuth(req, 'auth.login_locked', admin);
      return res.status(423).json({ success: false, message: `Account temporarily locked. Try again in ${mins} minute(s).` });
    }

    if (!(await bcrypt.compare(String(password), admin.password_hash))) {
      const locked = await registerFailure(admin);
      await logAuth(req, locked ? 'auth.account_locked' : 'auth.login_failed', admin);
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    if (admin.totp_enabled) {
      if (!totpCode) {
        return res.status(403).json({ success: false, code: 'TOTP_REQUIRED', message: 'Enter the 6-digit code from your authenticator app.' });
      }
      const secret = totpBox.decrypt(admin.totp_secret_enc);
      if (!secret || !totp.verifyCode(secret, totpCode)) {
        const locked = await registerFailure(admin);
        await logAuth(req, locked ? 'auth.account_locked' : 'auth.2fa_failed', admin);
        return res.status(401).json({ success: false, code: 'TOTP_INVALID', message: 'Invalid authentication code.' });
      }
    }

    await pool.execute('UPDATE admins SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?', [admin.id]);
    await logAuth(req, 'auth.login', admin);

    const token = generateToken({ id: admin.id, username: admin.username, role: admin.role });
    res.json({ success: true, message: 'Login successful', data: { token, admin: publicAdmin(admin) } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error during login.' });
  }
};

exports.getProfile = async (req, res) => {
  const [rows] = await pool.execute('SELECT totp_enabled FROM admins WHERE id = ?', [req.admin.id]);
  res.json({ success: true, data: publicAdmin({ ...req.admin, totp_enabled: rows[0]?.totp_enabled }) });
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < MIN_PASSWORD) {
      return res.status(400).json({ success: false, message: `New password must be at least ${MIN_PASSWORD} characters.` });
    }

    const [admins] = await pool.execute('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
    if (!(await bcrypt.compare(String(currentPassword), admins[0].password_hash))) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    await pool.execute('UPDATE admins SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 12), req.admin.id]);
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

/* ---------- two-factor authentication ---------- */

exports.twoFactorSetup = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT totp_enabled FROM admins WHERE id = ?', [req.admin.id]);
    if (rows[0].totp_enabled) {
      return res.status(400).json({ success: false, message: 'Two-factor authentication is already enabled.' });
    }
    const secret = totp.generateSecret();
    await pool.execute('UPDATE admins SET totp_secret_enc = ?, totp_enabled = 0 WHERE id = ?', [totpBox.encrypt(secret), req.admin.id]);
    res.json({
      success: true,
      data: { secret, otpauthUri: totp.otpauthUri({ secret, account: req.admin.username, issuer: 'STHENOS GYM' }) },
    });
  } catch (error) {
    console.error('2FA setup error:', error);
    res.status(500).json({ success: false, message: 'Failed to start 2FA setup.' });
  }
};

exports.twoFactorEnable = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT totp_secret_enc, totp_enabled FROM admins WHERE id = ?', [req.admin.id]);
    const secret = rows[0].totp_secret_enc && totpBox.decrypt(rows[0].totp_secret_enc);
    if (!secret || rows[0].totp_enabled) {
      return res.status(400).json({ success: false, message: 'Start the 2FA setup first.' });
    }
    if (!totp.verifyCode(secret, req.body.code)) {
      return res.status(400).json({ success: false, message: 'That code is not valid. Check your authenticator app and try again.' });
    }
    await pool.execute('UPDATE admins SET totp_enabled = 1 WHERE id = ?', [req.admin.id]);
    await audit.record({ adminId: req.admin.id, username: req.admin.username, action: 'auth.2fa_enabled', entity: 'auth', ip: req.ip });
    res.json({ success: true });
  } catch (error) {
    console.error('2FA enable error:', error);
    res.status(500).json({ success: false, message: 'Failed to enable 2FA.' });
  }
};

exports.twoFactorDisable = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT password_hash, totp_secret_enc, totp_enabled FROM admins WHERE id = ?', [req.admin.id]);
    const row = rows[0];
    if (!row.totp_enabled) return res.status(400).json({ success: false, message: '2FA is not enabled.' });

    const secret = totpBox.decrypt(row.totp_secret_enc);
    const passwordOk = await bcrypt.compare(String(req.body.password || ''), row.password_hash);
    if (!passwordOk || !secret || !totp.verifyCode(secret, req.body.code)) {
      return res.status(400).json({ success: false, message: 'Password or authentication code is incorrect.' });
    }
    await pool.execute('UPDATE admins SET totp_enabled = 0, totp_secret_enc = NULL WHERE id = ?', [req.admin.id]);
    await audit.record({ adminId: req.admin.id, username: req.admin.username, action: 'auth.2fa_disabled', entity: 'auth', ip: req.ip });
    res.json({ success: true });
  } catch (error) {
    console.error('2FA disable error:', error);
    res.status(500).json({ success: false, message: 'Failed to disable 2FA.' });
  }
};
