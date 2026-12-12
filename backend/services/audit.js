const pool = require('../config/db');

/** Write one audit entry. Never throws: auditing must not break a request. */
async function record({ adminId = null, username = null, action, entity = null, entityId = null, method = null, path = null, status = null, ip = null, details = null }) {
  try {
    await pool.execute(
      `INSERT INTO audit_logs (admin_id, admin_username, action, entity, entity_id, method, path, status, ip, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [adminId, username, action, entity, entityId, method, path, status, ip, details ? JSON.stringify(details) : null]
    );
  } catch (error) {
    console.error('Audit write failed:', error.message);
  }
}

module.exports = { record };
