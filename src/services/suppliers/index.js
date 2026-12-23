// src/services/suppliers/index.js
// Exportación de todos los servicios modulares de proveedores y facturas

// Core CRUD operations
export {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  findOrCreateSupplier,
  getSupplierInvoices,
  createSupplierInvoice,
  updateSupplierInvoice,
  deleteSupplierInvoice,
  importSupplierInvoicesInBatch
} from './core.js';

// Import functionality
export {
  importSupplierInvoicesFromExcel
} from './import.js';

// Reporting functions
export {
  getMonthlySupplierPurchases,
  getAllMonthlySupplierPurchases
} from './reporting.js';

// Validation utilities
export {
  validateExcelRow,
  parseExcelDate,
  cleanString,
  cleanNumber,
  compareInvoiceData
} from './validation.js';

// Duplicate detection
export {
  checkForDuplicateInvoice
} from './duplicates.js';

// Types and constants
export {
  INVOICE_TYPES,
  INVOICE_TYPE_LABELS,
  PAYMENT_STATUS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_COLORS,
  calculateInvoiceType
} from './types.js';

// Backward compatibility - re-export main functions with original names
export { getSuppliers as getSupplierInvoicesSuppliers } from './core.js';
export { importSupplierInvoicesFromExcel as importFromExcel } from './import.js';
