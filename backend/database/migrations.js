/**
 * Idempotent column migrations for databases created before a column existed.
 * `CREATE TABLE IF NOT EXISTS` never alters an existing table, so new columns go here.
 * To add one: append to COLUMNS (and to schema.sql for fresh installs). Safe to re-run.
 */
const COLUMNS = [
  ['admins', 'failed_attempts', 'INT NOT NULL DEFAULT 0'],
  ['admins', 'locked_until', 'DATETIME NULL'],
  ['admins', 'totp_secret_enc', 'TEXT NULL'],
  ['admins', 'totp_enabled', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ['admins', 'last_login_at', 'DATETIME NULL'],
];

async function runMigrations(connection, database) {
  for (const [table, column, ddl] of COLUMNS) {
    const [rows] = await connection.query(
      'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [database, table, column]
    );
    if (!rows.length) {
      await connection.query(`ALTER TABLE \`${database}\`.\`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
      console.log(`  migrated: ${table}.${column}`);
    }
  }
}

module.exports = { runMigrations, COLUMNS };
