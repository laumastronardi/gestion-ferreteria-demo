// src/services/receiptsApi.js
import * as apiReceipts from './api/receiptsApi.js';

/**
 * Verifica si ya existe un recibo para un empleado en un mes/año específico
 */
export async function checkReceiptExists(employeeId, month, year, excludeReceiptId = null) {
  return apiReceipts.checkReceiptExists(employeeId, month, year, excludeReceiptId);
}

/**
 * Guarda un recibo de sueldo en la base de datos
 */
export async function saveReceipt(receiptData) {
  return apiReceipts.saveReceipt(receiptData);
}

/**
 * Actualiza un recibo existente
 */
export async function updateReceipt(employeeId, month, year, receiptData) {
  return apiReceipts.updateReceipt(employeeId, month, year, receiptData);
}

/**
 * Actualiza un recibo por su ID
 */
export async function updateReceiptById(receiptId, receiptData) {
  return apiReceipts.updateReceiptById(receiptId, receiptData);
}

/**
 * Obtiene todos los recibos de un empleado
 */
export async function getEmployeeReceipts(employeeId, limit = 50) {
  return apiReceipts.getEmployeeReceipts(employeeId, limit);
}

/**
 * Obtiene un recibo específico por empleado, mes y año
 */
export async function getReceipt(employeeId, month, year) {
  return apiReceipts.getReceipt(employeeId, month, year);
}

/**
 * Obtiene todos los recibos con paginación
 */
export async function getAllReceipts(page = 0, pageSize = 20, filters = {}) {
  return apiReceipts.getAllReceipts(page, pageSize, filters);
}

/**
 * Elimina un recibo
 */
export async function deleteReceipt(receiptId) {
  return apiReceipts.deleteReceipt(receiptId);
}

/**
 * Obtiene estadísticas de recibos para un mes y año específico
 */
export async function getReceiptsStatsByMonth(month, year) {
  return apiReceipts.getReceiptsStatsByMonth(month, year);
}

/**
 * Obtiene estadísticas de recibos
 */
export async function getReceiptsStats() {
  return apiReceipts.getReceiptsStats();
}

/**
 * Busca recibos por texto (nombre de empleado o comentarios)
 */
export async function searchReceipts(searchTerm, limit = 50) {
  return apiReceipts.searchReceipts(searchTerm, limit);
}

/**
 * Lo pagado en sueldos por mes, para Análisis
 */
export async function getLaborCostByMonth() {
  return apiReceipts.getLaborCostByMonth();
}

/**
 * Obtiene recibos agrupados por año para estadísticas
 */
export async function getReceiptsByYear() {
  return apiReceipts.getReceiptsByYear();
}
