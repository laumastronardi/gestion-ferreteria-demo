-- Gestión Demo - Esquema MySQL
-- Ejecutar: mysql -u root -p < server/db/schema.sql

CREATE DATABASE IF NOT EXISTS gestion_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gestion_demo;

-- Empleados
CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(100) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tarifas por hora
CREATE TABLE IF NOT EXISTS hourly_rates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  base_hourly_rate DECIMAL(10, 2) NOT NULL DEFAULT 0,
  overtime_hourly_rate DECIMAL(10, 2) NOT NULL DEFAULT 0,
  effective_from_month INT NOT NULL,
  effective_from_year INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  INDEX idx_employee_date (employee_id, effective_from_year, effective_from_month)
);

-- Recibos de sueldo
CREATE TABLE IF NOT EXISTS salary_receipts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  month INT NOT NULL,
  year INT NOT NULL,
  hours_worked DECIMAL(10, 2) DEFAULT 0,
  overtime_hours DECIMAL(10, 2) DEFAULT 0,
  sunday_hours DECIMAL(10, 2) DEFAULT 0,
  holiday_hours DECIMAL(10, 2) DEFAULT 0,
  base_hourly_rate DECIMAL(10, 2) DEFAULT 0,
  overtime_hourly_rate DECIMAL(10, 2) DEFAULT 0,
  advances DECIMAL(10, 2) DEFAULT 0,
  comments TEXT,
  expenses JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  UNIQUE KEY unique_employee_month_year (employee_id, month, year)
);

-- Ventas diarias
-- source: 'manual' (carga a mano) | 'clover' (sync automático desde la terminal)
-- external_ref: identidad estable del total diario que trae Clover,
--   'clover:{fecha}:{payment_method}:{card_type|-}'. UNIQUE para que el sync haga
--   upsert en vez de duplicar. Las filas manuales van con NULL y MySQL permite
--   múltiples NULL en un índice UNIQUE, así que no chocan entre sí.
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

-- Log de corridas del sync de Clover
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

-- Transacciones diarias
CREATE TABLE IF NOT EXISTS daily_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  date DATE NOT NULL,
  type VARCHAR(50) NOT NULL,
  category VARCHAR(100) NOT NULL,
  subcategory VARCHAR(100) DEFAULT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  description TEXT,
  reference_number VARCHAR(100) DEFAULT NULL,
  card_type VARCHAR(50) DEFAULT NULL,
  card_method VARCHAR(50) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_date (date)
);

-- Ítems de "Gastos Fijos" (se administran desde la app, ver server/routes/fixedExpenseTemplates.js)
CREATE TABLE IF NOT EXISTS fixed_expense_groups (
  id VARCHAR(50) PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS fixed_expense_templates (
  id VARCHAR(50) PRIMARY KEY,
  label VARCHAR(150) NOT NULL,
  category VARCHAR(100) NOT NULL,
  group_id VARCHAR(50) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  FOREIGN KEY (group_id) REFERENCES fixed_expense_groups(id)
);

INSERT IGNORE INTO fixed_expense_groups (id, label, sort_order) VALUES
  ('operativo', 'Operativo', 0),
  ('servicios', 'Servicios', 1),
  ('impuestos', 'Impuestos y tasas', 2),
  ('sindical', 'Cargas sociales y sindicales', 3),
  ('seguros_profesionales', 'Seguros y profesionales', 4),
  ('comisiones', 'Comisiones', 5),
  ('marketing', 'Marketing', 6);

INSERT IGNORE INTO fixed_expense_templates (id, label, category, group_id, sort_order) VALUES
  ('alquiler', 'Alquiler', 'rent', 'operativo', 0),
  ('luz', 'Luz', 'utilities', 'servicios', 1),
  ('internet', 'Internet', 'utilities', 'servicios', 2),
  ('telefono', 'Teléfono', 'utilities', 'servicios', 3),
  ('iibb', 'IIBB', 'taxes', 'impuestos', 4),
  ('ganancias', 'Anticipo Ganancias', 'taxes', 'impuestos', 5),
  ('seg_e_hig', 'Seguridad e Higiene', 'taxes', 'impuestos', 6),
  ('cargas_sociales', 'Cargas Sociales', 'payroll_charges', 'sindical', 7),
  ('sindicato', 'Sindicato', 'union_fees', 'sindical', 8),
  ('seguro', 'Seguro', 'insurance', 'seguros_profesionales', 9),
  ('contador', 'Contador', 'professional_fees', 'seguros_profesionales', 10),
  ('comisiones_tarjeta', 'Comisiones Tarjeta', 'bank_fees', 'comisiones', 11),
  ('publicidad', 'Publicidad online', 'marketing', 'marketing', 12);

-- Resúmenes mensuales
CREATE TABLE IF NOT EXISTS monthly_summaries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  month INT NOT NULL,
  year INT NOT NULL,
  total_income DECIMAL(12, 2) DEFAULT 0,
  total_expenses DECIMAL(12, 2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_month_year (month, year)
);

-- Proveedores
CREATE TABLE IF NOT EXISTS suppliers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  cuit VARCHAR(20) DEFAULT NULL,
  cbu VARCHAR(50) DEFAULT NULL,
  address TEXT,
  contact_info JSON,
  payment_term_days INT DEFAULT 0,
  discount DECIMAL(5, 2) DEFAULT 0,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_active (active)
);

-- Facturas de proveedores
CREATE TABLE IF NOT EXISTS supplier_invoices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  supplier_id INT NOT NULL,
  invoice_number VARCHAR(100),
  invoice_date DATE NOT NULL,
  net_amount DECIMAL(12, 2) DEFAULT 0, -- en negativo si es nota de crédito
  iva_percentage DECIMAL(5, 2) DEFAULT 0,
  iva_amount DECIMAL(12, 2) DEFAULT 0,
  apply_gross_income BOOLEAN DEFAULT FALSE,
  gross_income_percentage DECIMAL(5, 2) DEFAULT 4.0,
  discount DECIMAL(12, 2) DEFAULT 0,
  other_charges DECIMAL(12, 2) DEFAULT 0,
  notes TEXT,
  import_batch_id VARCHAR(100) DEFAULT NULL,
  invoice_type VARCHAR(20) DEFAULT 'invoice', -- invoice | credit_note
  payment_status VARCHAR(50) DEFAULT 'A pagar',
  payment_date DATE DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
  INDEX idx_supplier (supplier_id),
  INDEX idx_date (invoice_date),
  INDEX idx_payment_status (payment_status)
);

-- Perfiles de usuario (auth)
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

-- Comprobantes de ARCA (emitidos y recibidos), que carga un proceso aparte por
-- POST /api/arca/comprobantes. La clave natural evita duplicados al repetir un rango.
CREATE TABLE IF NOT EXISTS arca_comprobantes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  direccion VARCHAR(10) NOT NULL,              -- emitido | recibido
  fecha_emision DATE NOT NULL,
  tipo_comprobante SMALLINT NOT NULL,          -- código AFIP (1 = Factura A, 6 = Factura B, ...)
  punto_venta SMALLINT NOT NULL,
  numero_desde INT NOT NULL,
  numero_hasta INT NOT NULL,
  cae VARCHAR(20) DEFAULT NULL,                -- NULL: confirmado que no todos los comprobantes recibidos lo tienen
  tipo_doc_contraparte SMALLINT NOT NULL,      -- código AFIP (80 = CUIT, 96 = DNI, ...)
  nro_doc_contraparte VARCHAR(20) NOT NULL,
  denominacion_contraparte VARCHAR(255) DEFAULT NULL,
  tipo_cambio DECIMAL(10, 4) NOT NULL DEFAULT 1,
  moneda VARCHAR(10) NOT NULL DEFAULT '$',
  imp_neto_gravado_iva_0 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  iva_2_5 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_neto_gravado_iva_2_5 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  iva_5 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_neto_gravado_iva_5 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  iva_10_5 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_neto_gravado_iva_10_5 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  iva_21 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_neto_gravado_iva_21 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  iva_27 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_neto_gravado_iva_27 DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_neto_gravado_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_neto_no_gravado DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_op_exentas DECIMAL(12, 2) NOT NULL DEFAULT 0,
  otros_tributos DECIMAL(12, 2) NOT NULL DEFAULT 0,
  total_iva DECIMAL(12, 2) NOT NULL DEFAULT 0,
  imp_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_comprobante_natural (
    direccion, tipo_comprobante, punto_venta, numero_desde, numero_hasta,
    tipo_doc_contraparte, nro_doc_contraparte
  ),
  INDEX idx_fecha (fecha_emision),
  INDEX idx_direccion (direccion),
  INDEX idx_contraparte (nro_doc_contraparte)
);

-- Corridas de esa carga
CREATE TABLE IF NOT EXISTS arca_sync_runs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  range_start DATE NOT NULL,
  range_end   DATE NOT NULL,
  status      VARCHAR(20) NOT NULL,      -- running | ok | error
  trigger_src VARCHAR(20) NOT NULL,      -- cron | manual
  emitidos_count  INT DEFAULT 0,
  recibidos_count INT DEFAULT 0,
  tramos_count    INT DEFAULT 0,
  total_amount    DECIMAL(12, 2) DEFAULT 0,
  error       TEXT DEFAULT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_created (created_at)
);
