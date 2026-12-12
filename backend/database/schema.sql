-- =============================================================================
-- STHENOS GYM — Complete Database Schema & Seed Data
-- Run: cd backend && npm run seed
-- Default admin (password set by seed.js): admin / admin123
-- Default PDF templates are inserted by seed.js from templateFields.js
-- =============================================================================

CREATE DATABASE IF NOT EXISTS sthenos_gym CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sthenos_gym;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role ENUM('super_admin', 'admin', 'staff') DEFAULT 'admin',
  is_active TINYINT(1) DEFAULT 1,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  totp_secret_enc TEXT NULL,
  totp_enabled TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS custom_form_fields (
  id INT AUTO_INCREMENT PRIMARY KEY,
  field_name VARCHAR(100) NOT NULL,
  field_label VARCHAR(255) NOT NULL,
  field_type ENUM('text', 'number', 'email', 'tel', 'date', 'textarea', 'select', 'checkbox') DEFAULT 'text',
  field_options JSON NULL,
  is_required TINYINT(1) DEFAULT 0,
  display_order INT DEFAULT 0,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS package_types (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  default_monthly_fee DECIMAL(10, 2) NOT NULL DEFAULT 0,
  duration_months INT DEFAULT 1,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gym_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(100) NOT NULL UNIQUE,
  setting_value TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pdf_templates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  template_type ENUM('registration', 'invoice') NOT NULL,
  page_size ENUM('A4', '2inch', '4inch') DEFAULT 'A4',
  logo_path VARCHAR(500),
  layout JSON NOT NULL,
  is_active TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_type_active (template_type, is_active)
);

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  city VARCHAR(100),
  address TEXT,
  cnic VARCHAR(20) NOT NULL UNIQUE,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(255),
  age INT,
  package_type_id INT,
  package_type_name VARCHAR(100),
  registration_date DATE NOT NULL,
  fee_submission_date DATE NOT NULL,
  monthly_fee DECIMAL(10, 2) NOT NULL DEFAULT 0,
  status ENUM('active', 'inactive', 'suspended') DEFAULT 'active',
  photo_path VARCHAR(500),
  registration_pdf_path VARCHAR(500),
  custom_fields JSON,
  notes TEXT,
  created_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (package_type_id) REFERENCES package_types(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
  INDEX idx_status (status),
  INDEX idx_name (name),
  INDEX idx_phone (phone),
  INDEX idx_cnic (cnic),
  INDEX idx_registration_date (registration_date),
  INDEX idx_fee_submission_date (fee_submission_date)
);

CREATE TABLE IF NOT EXISTS fee_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  fee_month DATE NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  due_date DATE NOT NULL,
  status ENUM('pending', 'paid', 'overdue', 'waived') DEFAULT 'pending',
  paid_date DATETIME NULL,
  paid_amount DECIMAL(10, 2) NULL,
  payment_method ENUM('cash', 'card', 'bank_transfer', 'other') DEFAULT 'cash',
  invoice_path VARCHAR(500),
  notes TEXT,
  marked_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by) REFERENCES admins(id) ON DELETE SET NULL,
  UNIQUE KEY unique_customer_month (customer_id, fee_month),
  INDEX idx_status (status),
  INDEX idx_due_date (due_date)
);

CREATE TABLE IF NOT EXISTS alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  fee_record_id INT,
  alert_type ENUM('due_today', 'overdue', 'payment_received', 'registration') DEFAULT 'due_today',
  message TEXT NOT NULL,
  is_read TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  FOREIGN KEY (fee_record_id) REFERENCES fee_records(id) ON DELETE SET NULL,
  INDEX idx_is_read (is_read),
  INDEX idx_created_at (created_at)
);

CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  check_in DATETIME NOT NULL,
  check_out DATETIME NULL,
  method ENUM('manual', 'code') DEFAULT 'manual',
  marked_by INT,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by) REFERENCES admins(id) ON DELETE SET NULL,
  INDEX idx_check_in (check_in),
  INDEX idx_customer_checkin (customer_id, check_in)
);

CREATE TABLE IF NOT EXISTS expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category VARCHAR(60) NOT NULL,
  description VARCHAR(255),
  amount DECIMAL(10, 2) NOT NULL,
  expense_date DATE NOT NULL,
  payment_method ENUM('cash', 'card', 'bank_transfer', 'other') DEFAULT 'cash',
  created_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
  INDEX idx_expense_date (expense_date),
  INDEX idx_category (category)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NULL,
  admin_username VARCHAR(100) NULL,
  action VARCHAR(80) NOT NULL,
  entity VARCHAR(40) NULL,
  entity_id VARCHAR(40) NULL,
  method VARCHAR(10) NULL,
  path VARCHAR(255) NULL,
  status SMALLINT NULL,
  ip VARCHAR(64) NULL,
  details JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at),
  INDEX idx_audit_entity (entity, created_at),
  INDEX idx_audit_admin (admin_username, created_at)
);

CREATE TABLE IF NOT EXISTS payment_config (
  id TINYINT PRIMARY KEY DEFAULT 1,
  secret_key_enc TEXT NULL,
  webhook_secret_enc TEXT NULL,
  key_hint VARCHAR(12) NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payment_links (
  id INT AUTO_INCREMENT PRIMARY KEY,
  fee_record_id INT NOT NULL,
  session_id VARCHAR(255) NOT NULL UNIQUE,
  url TEXT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(8) NOT NULL,
  status ENUM('open', 'paid', 'expired') NOT NULL DEFAULT 'open',
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  paid_at DATETIME NULL,
  FOREIGN KEY (fee_record_id) REFERENCES fee_records(id) ON DELETE CASCADE,
  INDEX idx_link_fee (fee_record_id, status)
);

CREATE TABLE IF NOT EXISTS membership_freezes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason VARCHAR(255) NULL,
  ended_at DATETIME NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  INDEX idx_freeze_customer (customer_id, ended_at)
);

CREATE TABLE IF NOT EXISTS leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(255) NULL,
  source VARCHAR(40) NULL,
  interest VARCHAR(100) NULL,
  status ENUM('new', 'contacted', 'trial', 'won', 'lost') NOT NULL DEFAULT 'new',
  follow_up_date DATE NULL,
  notes TEXT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_lead_status (status, follow_up_date)
);

CREATE TABLE IF NOT EXISTS classes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  trainer VARCHAR(100) NULL,
  weekday TINYINT NOT NULL,
  start_time TIME NOT NULL,
  duration_min INT NOT NULL DEFAULT 60,
  capacity INT NOT NULL DEFAULT 20,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS class_bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  class_id INT NOT NULL,
  customer_id INT NOT NULL,
  session_date DATE NOT NULL,
  status ENUM('booked', 'attended', 'cancelled') NOT NULL DEFAULT 'booked',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  UNIQUE KEY unique_booking (class_id, customer_id, session_date),
  INDEX idx_booking_date (session_date)
);

CREATE TABLE IF NOT EXISTS ai_config (
  config_key VARCHAR(60) PRIMARY KEY,
  config_value TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_summaries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  period ENUM('daily', 'weekly') NOT NULL,
  content MEDIUMTEXT NOT NULL,
  source ENUM('ai', 'rules') NOT NULL DEFAULT 'rules',
  provider VARCHAR(30) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_period_created (period, created_at)
);

CREATE TABLE IF NOT EXISTS ai_notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  severity ENUM('info', 'warning', 'critical') DEFAULT 'info',
  kind VARCHAR(40) NOT NULL,
  title VARCHAR(255) NOT NULL,
  body TEXT,
  link VARCHAR(255) NULL,
  dedupe_key VARCHAR(120) NOT NULL UNIQUE,
  is_read TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_unread (is_read, created_at)
);

-- -----------------------------------------------------------------------------
-- Seed: Package types
-- -----------------------------------------------------------------------------

INSERT INTO package_types (name, description, default_monthly_fee, duration_months) VALUES
('Basic', 'Basic gym membership', 3000.00, 1),
('Standard', 'Standard membership with trainer access', 5000.00, 1),
('Premium', 'Premium all-access membership', 8000.00, 1),
('Annual', 'Annual membership plan', 50000.00, 12)
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- -----------------------------------------------------------------------------
-- Seed: Gym & application settings
-- -----------------------------------------------------------------------------

INSERT INTO gym_settings (setting_key, setting_value) VALUES
('gym_name', 'STHENOS GYM'),
('gym_address', ''),
('gym_phone', ''),
('gym_email', ''),
('alert_sound_enabled', 'true'),
('alert_sound_type', 'chime'),
('alert_sound_duration', '1.5'),
('alert_sound_path', ''),
('alert_poll_seconds', '30'),
('app_logo_path', ''),
('theme_primary', '#e94560'),
('theme_accent', '#ff6b6b'),
('theme_bg_primary', '#0f172a'),
('theme_bg_secondary', '#1e293b'),
('language', 'en'),
('currency', 'PKR'),
('locale', 'en-PK'),
('timezone', 'Asia/Karachi'),
('default_country_code', '92')
ON DUPLICATE KEY UPDATE setting_key = setting_key;
