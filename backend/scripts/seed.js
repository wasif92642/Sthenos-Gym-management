require('dotenv').config();
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const { runMigrations } = require('../database/migrations');
const { DEFAULT_REGISTRATION_LAYOUT, DEFAULT_INVOICE_LAYOUT } = require('../utils/templateFields');

const SCHEMA_FILE = path.join(__dirname, '..', 'database', 'schema.sql');

async function seed() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  try {
    console.log('Applying schema and seed data from database/schema.sql ...');
    const sql = fs.readFileSync(SCHEMA_FILE, 'utf8');
    await connection.query(sql);
    console.log('Schema and static seed data applied.');

    await runMigrations(connection, 'sthenos_gym');

    // Only create the first admin; never overwrite the password of an existing account.
    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD || 'admin123';
    const hash = await bcrypt.hash(initialPassword, 12);
    const [created] = await connection.query(
      `INSERT IGNORE INTO sthenos_gym.admins (username, email, password_hash, full_name, role)
       VALUES ('admin', 'admin@sthenosgym.com', ?, 'System Administrator', 'super_admin')`,
      [hash]
    );
    if (created.affectedRows) {
      console.log('Default admin created (username: admin).');
      if (!process.env.ADMIN_INITIAL_PASSWORD) {
        console.log('  Password: admin123  <-- change it immediately, or set ADMIN_INITIAL_PASSWORD before seeding.');
      }
    } else {
      console.log('Admin account already exists - password left unchanged.');
    }

    const [existing] = await connection.query(
      'SELECT COUNT(*) as count FROM sthenos_gym.pdf_templates'
    );

    if (existing[0].count === 0) {
      await connection.query(
        `INSERT INTO sthenos_gym.pdf_templates (name, template_type, page_size, layout, is_active) VALUES
         ('Default Registration Form', 'registration', 'A4', ?, 1),
         ('Default Fee Receipt', 'invoice', '4inch', ?, 1)`,
        [JSON.stringify(DEFAULT_REGISTRATION_LAYOUT), JSON.stringify(DEFAULT_INVOICE_LAYOUT)]
      );
      console.log('Default PDF templates created.');
    } else {
      console.log('PDF templates already exist — skipped.');
    }

    console.log('Database seed completed successfully.');
  } catch (error) {
    console.error('Seed error:', error.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

seed();
