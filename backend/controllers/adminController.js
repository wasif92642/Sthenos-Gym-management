const pool = require('../config/db');
const audit = require('../services/audit');

exports.listAudit = async (req, res) => {
  try {
    const params = [];
    let where = ' WHERE 1=1';
    const { entity, action, admin, from, to } = req.query;
    if (entity) { where += ' AND entity = ?'; params.push(String(entity)); }
    if (action) { where += ' AND action LIKE ?'; params.push(`%${String(action)}%`); }
    if (admin) { where += ' AND admin_username LIKE ?'; params.push(`%${String(admin)}%`); }
    if (from) { where += ' AND created_at >= ?'; params.push(`${from} 00:00:00`); }
    if (to) { where += ' AND created_at <= ?'; params.push(`${to} 23:59:59`); }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const [[total]] = await pool.execute(`SELECT COUNT(*) AS c FROM audit_logs ${where}`, params);
    const [rows] = await pool.query(
      `SELECT id, admin_id, admin_username, action, entity, entity_id, method, path, status, ip, created_at
       FROM audit_logs ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const [entities] = await pool.execute('SELECT DISTINCT entity FROM audit_logs WHERE entity IS NOT NULL ORDER BY entity');
    res.json({ success: true, data: rows, total: Number(total.c), entities: entities.map((e) => e.entity) });
  } catch (error) {
    console.error('Audit list error:', error);
    res.status(500).json({ success: false, message: 'Failed to load audit log.' });
  }
};

const fs = require('fs');
const path = require('path');
const { TABLES, ADMIN_REFS } = require('../services/backupTables');

async function collect() {
  const data = {};
  for (const name of TABLES) {
    const [rows] = await pool.query(`SELECT * FROM \`${name}\``);
    data[name] = rows;
  }
  const [staff] = await pool.query('SELECT id, username, email, full_name, role, is_active, created_at FROM admins');
  data.staff = staff; // informational only; accounts are never restored
  return { app: 'sthenos-gym', version: 2, exportedAt: new Date().toISOString(), tables: data };
}

// Full data export for backup / migration. Secrets and password hashes are never included.
exports.backup = async (req, res) => {
  try {
    const payload = await collect();
    await audit.record({
      adminId: req.admin.id, username: req.admin.username, action: 'backup.export',
      entity: 'backup', method: 'GET', path: req.originalUrl.split('?')[0], status: 200, ip: req.ip,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="sthenos-backup-${stamp}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error('Backup error:', error);
    res.status(500).json({ success: false, message: 'Backup failed.' });
  }
};

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const toDb = (v) => {
  if (typeof v === 'string' && ISO.test(v)) return new Date(v);
  if (v && typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v);
  return v;
};

// Replaces all business data with the contents of a backup file (atomic; staff accounts are kept).
exports.restore = async (req, res) => {
  const payload = req.body?.backup;
  if (req.body?.confirm !== 'RESTORE') {
    return res.status(400).json({ success: false, message: 'Type RESTORE to confirm.' });
  }
  if (!payload || payload.app !== 'sthenos-gym' || !payload.tables || typeof payload.tables !== 'object') {
    return res.status(400).json({ success: false, message: 'This is not a STHENOS GYM backup file.' });
  }

  let safetyFile;
  const conn = await pool.getConnection();
  try {
    // Safety net: snapshot the current data before replacing it.
    const dir = path.join(__dirname, '..', 'uploads', 'backups');
    fs.mkdirSync(dir, { recursive: true });
    safetyFile = path.join(dir, `pre-restore-${Date.now()}.json`);
    fs.writeFileSync(safetyFile, JSON.stringify(await collect()));

    const colsByTable = {};
    for (const t of TABLES) {
      const [cols] = await conn.query('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [t]);
      colsByTable[t] = cols.map((c) => c.COLUMN_NAME);
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    await conn.beginTransaction();
    for (const t of [...TABLES].reverse()) await conn.query(`DELETE FROM \`${t}\``);

    const restored = {};
    for (const t of TABLES) {
      const rows = Array.isArray(payload.tables[t]) ? payload.tables[t] : [];
      const cols = colsByTable[t];
      restored[t] = rows.length;
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200);
        const use = cols.filter((c) => chunk.some((r) => c in r));
        if (!use.length) continue;
        await conn.query(`INSERT INTO \`${t}\` (${use.map((c) => `\`${c}\``).join(', ')}) VALUES ?`,
          [chunk.map((r) => use.map((c) => toDb(r[c] ?? null)))]);
      }
    }
    for (const [t, c] of ADMIN_REFS) {
      await conn.query(`UPDATE \`${t}\` SET \`${c}\` = NULL WHERE \`${c}\` IS NOT NULL AND \`${c}\` NOT IN (SELECT id FROM admins)`);
    }
    await conn.commit();

    await audit.record({ adminId: req.admin.id, username: req.admin.username, action: 'backup.restore', entity: 'backup', method: 'POST', status: 200, ip: req.ip });
    res.json({ success: true, message: 'Backup restored.', data: { restored, safetyBackup: path.basename(safetyFile) } });
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error('Restore error:', error);
    res.status(500).json({ success: false, message: `Restore failed and nothing was changed: ${error.message}`, safetyBackup: safetyFile && path.basename(safetyFile) });
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    conn.release();
  }
};
