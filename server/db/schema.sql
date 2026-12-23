-- Esquema completo de la demo. Lo carga `npm run db:init` en la base DB_NAME.
CREATE DATABASE IF NOT EXISTS gestion_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gestion_demo;

CREATE TABLE IF NOT EXISTS daily_sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  date DATE NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  payment_method VARCHAR(50) NOT NULL,
  card_type VARCHAR(50) DEFAULT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'manual',
  external_ref VARCHAR(120) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_external_ref (external_ref),
  INDEX idx_date (date),
  INDEX idx_payment (payment_method),
  INDEX idx_source (source)
);

CREATE TABLE IF NOT EXISTS clover_sync_runs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  range_start DATE NOT NULL,
  range_end   DATE NOT NULL,
  status      VARCHAR(20) NOT NULL,      -- ok | error | dry_run
  trigger_src VARCHAR(20) NOT NULL,      -- cron | manual
  payments_count INT DEFAULT 0,
  buckets_count  INT DEFAULT 0,
  total_amount   DECIMAL(12, 2) DEFAULT 0,
  unmapped    JSON DEFAULT NULL,
  error       TEXT DEFAULT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_created (created_at)
);

CREATE TABLE IF NOT EXISTS user_profiles (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  full_name VARCHAR(255),
  role VARCHAR(50) DEFAULT 'empleado',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email),
  INDEX idx_active (is_active)
);

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  code VARCHAR(20) DEFAULT NULL,           -- código en el sistema de facturación (migración 011)
  phone VARCHAR(50) DEFAULT NULL,
  email VARCHAR(255) DEFAULT NULL,
  cuit VARCHAR(20) DEFAULT NULL,
  payment_type ENUM('contado', 'plazo') NOT NULL DEFAULT 'contado',
  payment_term_days INT DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by VARCHAR(36) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customers_code (code),
  INDEX idx_customers_name (name),
  INDEX idx_customers_active (active)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_operations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  origin ENUM('presupuesto', 'factura') NOT NULL DEFAULT 'presupuesto',
  budget_number VARCHAR(50) DEFAULT NULL,
  budget_date DATE DEFAULT NULL,           -- NULL solo en origen factura (008)
  channel ENUM('whatsapp', 'mail') DEFAULT NULL,
  total_amount DECIMAL(14, 2) DEFAULT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pendiente',
  approved_at DATETIME DEFAULT NULL,       -- UTC (UTC_TIMESTAMP() al aprobar)
  approved_by VARCHAR(36) DEFAULT NULL,
  created_by VARCHAR(36) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  INDEX idx_operations_customer (customer_id),
  INDEX idx_operations_status (status),
  INDEX idx_operations_budget_number (budget_number)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS budget_versions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  operation_id INT NOT NULL,
  version_number INT NOT NULL,
  pdf_key VARCHAR(255) NOT NULL,
  pdf_name VARCHAR(255) DEFAULT NULL,
  pdf_size INT DEFAULT NULL,
  total_amount DECIMAL(14, 2) DEFAULT NULL,
  change_notes TEXT DEFAULT NULL,
  is_final BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by VARCHAR(36) DEFAULT NULL,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (operation_id) REFERENCES account_operations(id),
  UNIQUE KEY uq_budget_version (operation_id, version_number),
  UNIQUE KEY uq_budget_pdf_key (pdf_key)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  int_value INT NOT NULL,
  updated_by VARCHAR(36) DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_invoices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  operation_id INT NOT NULL,
  invoice_number VARCHAR(50) NOT NULL,
  remito_number VARCHAR(50) DEFAULT NULL,  -- opcional (migración 010)
  invoice_date DATE NOT NULL,
  amount DECIMAL(14, 2) NOT NULL,
  due_date DATE DEFAULT NULL,
  pdf_key VARCHAR(255) NOT NULL,
  pdf_name VARCHAR(255) DEFAULT NULL,
  pdf_size INT DEFAULT NULL,
  created_by VARCHAR(36) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  voided_at DATETIME DEFAULT NULL,         -- UTC
  voided_by VARCHAR(36) DEFAULT NULL,
  FOREIGN KEY (operation_id) REFERENCES account_operations(id),
  UNIQUE KEY uq_invoice_pdf_key (pdf_key),
  INDEX idx_invoices_operation (operation_id),
  INDEX idx_invoices_due_date (due_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  operation_id INT NOT NULL,
  invoice_id INT NOT NULL,                 -- factura que paga (migración 009)
  payment_date DATE NOT NULL,
  method ENUM('transferencia', 'efectivo') NOT NULL,
  amount_settled DECIMAL(14, 2) NOT NULL,
  cash_amount DECIMAL(14, 2) NOT NULL,
  discount_pct DECIMAL(5, 2) DEFAULT NULL,
  discount_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
  created_by VARCHAR(36) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  voided_at DATETIME DEFAULT NULL,         -- UTC
  voided_by VARCHAR(36) DEFAULT NULL,
  FOREIGN KEY (operation_id) REFERENCES account_operations(id),
  CONSTRAINT fk_payments_invoice FOREIGN KEY (invoice_id) REFERENCES account_invoices(id),
  INDEX idx_payments_operation (operation_id),
  INDEX idx_payments_invoice (invoice_id)
) ENGINE=InnoDB;

INSERT IGNORE INTO account_settings (setting_key, int_value) VALUES
  ('budget_validity_days', 7),
  ('due_soon_threshold_days', 3),
  ('cash_discount_pct', 10);
