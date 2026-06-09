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
('theme_bg_secondary', '#1e293b')
ON DUPLICATE KEY UPDATE setting_key = setting_key;
