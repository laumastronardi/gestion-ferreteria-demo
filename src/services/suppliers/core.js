// src/services/suppliers/core.js
import * as apiSuppliers from '../api/suppliersApi.js';

// =============================================
// GESTIÓN DE PROVEEDORES
// =============================================

/**
 * Obtener todos los proveedores
 */
export async function getSuppliers() {
  return apiSuppliers.getSuppliers();
}

/**
 * Crear un nuevo proveedor
 */
export async function createSupplier(supplierData) {
  return apiSuppliers.createSupplier(supplierData);
}

/**
 * Actualizar un proveedor existente
 */
export async function updateSupplier(supplierId, supplierData) {
  return apiSuppliers.updateSupplier(supplierId, supplierData);
}

/**
 * Eliminar proveedor (solo si no tiene facturas asociadas)
 */
export async function deleteSupplier(supplierId) {
  return apiSuppliers.deleteSupplier(supplierId);
}

/**
 * Buscar o crear proveedor
 */
export async function findOrCreateSupplier(supplierName) {
  return apiSuppliers.findOrCreateSupplier(supplierName);
}

// =============================================
// GESTIÓN DE FACTURAS DE PROVEEDORES
// =============================================

/**
 * Obtener facturas de proveedores con filtros - SIN LÍMITES (con paginación automática)
 */
export async function getSupplierInvoices(filters = {}) {
  return apiSuppliers.getSupplierInvoices(filters);
}

/**
 * Crear factura de proveedor - Estructura optimizada
 */
export async function createSupplierInvoice(invoiceData) {
  return apiSuppliers.createSupplierInvoice(invoiceData);
}

/**
 * Actualizar factura de proveedor - Estructura optimizada
 */
export async function updateSupplierInvoice(id, invoiceData) {
  return apiSuppliers.updateSupplierInvoice(id, invoiceData);
}

/**
 * Eliminar factura de proveedor
 */
export async function deleteSupplierInvoice(id) {
  return apiSuppliers.deleteSupplierInvoice(id);
}

/**
 * Importación en lote de facturas - Estructura optimizada
 */
export async function importSupplierInvoicesInBatch(invoicesData, batchId) {
  return apiSuppliers.importSupplierInvoicesInBatch(invoicesData, batchId);
}
