// src/services/suppliers/duplicates.js
import * as apiSuppliers from '../api/suppliersApi.js';

/**
 * Verificar si existe una factura duplicada y comparar datos
 */
export async function checkForDuplicateInvoice(supplierName, invoiceNumber, invoiceDate, invoiceData = null) {
  try {
    const { data: suppliers } = await apiSuppliers.getSuppliers();
    const supplier = (suppliers || []).find(s => s.name?.toLowerCase().trim() === supplierName?.toLowerCase().trim())
      || (suppliers || []).find(s => supplierName?.toLowerCase().includes(s.name?.toLowerCase()));
    if (!supplier) return { exists: false, existingInvoice: null, error: null };
    const { data: existing } = await apiSuppliers.checkForDuplicateInvoice(supplier.id, invoiceNumber, invoiceDate);
    return { exists: !!existing, existingInvoice: existing || null, error: null };
  } catch (e) {
    return { exists: false, existingInvoice: null, error: e.message };
  }
}
