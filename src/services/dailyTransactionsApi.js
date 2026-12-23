import * as apiTransactions from './api/dailyTransactionsApi.js';

// Categorías disponibles
export const INCOME_CATEGORIES = {
  cash_sales: 'Ventas en Efectivo',
  card_sales: 'Ventas con Tarjeta',
  other_income: 'Otros Ingresos'
};

export const EXPENSE_CATEGORIES = {
  supplier_purchases: 'Compras a Proveedores',
  employee_salaries: 'Sueldos de Empleados',
  rent: 'Alquiler',
  utilities: 'Servicios Públicos',
  taxes: 'Impuestos',
  insurance: 'Seguros',
  marketing: 'Marketing/Publicidad',
  maintenance: 'Mantenimiento',
  transportation: 'Transporte',
  office_supplies: 'Insumos de Oficina',
  professional_fees: 'Honorarios Profesionales',
  payroll_charges: 'Cargas Sociales',
  union_fees: 'Sindicato / Obra Social',
  bank_fees: 'Comisiones Bancarias',
  other_expenses: 'Otros Gastos'
};

// Categorías de EXPENSE_CATEGORIES que ya están contabilizadas por otra fuente
// del P&L real (ver business-analytics: supplier_invoices / salary_receipts) —
// se excluyen del alta de gastos fijos para no duplicar el costo.
export const DOUBLE_COUNTED_EXPENSE_CATEGORIES = ['supplier_purchases', 'employee_salaries'];

export const FIXED_EXPENSE_CATEGORIES = Object.fromEntries(
  Object.entries(EXPENSE_CATEGORIES).filter(([key]) => !DOUBLE_COUNTED_EXPENSE_CATEGORIES.includes(key))
);

export const CARD_TYPES = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  other: 'Otra'
};

export const CARD_METHODS = {
  debito: 'Débito',
  credito: 'Crédito'
};

/**
 * Crear una nueva transacción diaria
 */
export async function createTransaction(transactionData) {
  return apiTransactions.createTransaction(transactionData);
}

/**
 * Obtener transacciones por fecha
 */
export async function getTransactionsByDate(startDate, endDate) {
  return apiTransactions.getTransactionsByDate(startDate, endDate);
}

/**
 * Obtener transacciones por subcategoría (usado para el período de "Gastos Fijos",
 * que se guarda en subcategory como "YYYY-MM" y es independiente de la fecha de pago)
 */
export async function getTransactionsBySubcategory(subcategory) {
  return apiTransactions.getTransactionsBySubcategory(subcategory);
}

/**
 * Obtener transacciones de un día específico
 */
export async function getTransactionsByDay(date) {
  return apiTransactions.getTransactionsByDay(date);
}

/**
 * Obtener transacciones de un mes específico
 */
export async function getTransactionsByMonth(month, year) {
  return apiTransactions.getTransactionsByMonth(month, year);
}

/**
 * Actualizar una transacción
 */
export async function updateTransaction(id, transactionData) {
  return apiTransactions.updateTransaction(id, transactionData);
}

/**
 * Eliminar una transacción
 */
export async function deleteTransaction(id) {
  return apiTransactions.deleteTransaction(id);
}

/**
 * Obtener resumen mensual
 */
export async function getMonthlySummary(month, year) {
  return apiTransactions.getMonthlySummary(month, year);
}

/**
 * Obtener todos los resúmenes mensuales
 */
export async function getAllMonthlySummaries() {
  return apiTransactions.getAllMonthlySummaries();
}

/**
 * Recalcular resumen mensual manualmente
 */
export async function recalculateMonthlySummary(month, year) {
  return apiTransactions.recalculateMonthlySummary(month, year);
}
