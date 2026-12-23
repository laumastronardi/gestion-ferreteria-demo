// src/services/suppliers/reporting.js
import * as apiSuppliers from '../api/suppliersApi.js';

/**
 * Obtener resumen mensual de compras por proveedor
 */
export async function getMonthlySupplierPurchases(year, month) {
  return apiSuppliers.getMonthlySupplierPurchases(year, month);
}

/**
 * Obtener todos los resúmenes mensuales
 */
export async function getAllMonthlySupplierPurchases() {
  return apiSuppliers.getAllMonthlySupplierPurchases();
}
