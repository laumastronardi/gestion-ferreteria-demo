import { api } from '../../api/client.js';
import { normalizeDateToISO } from '../../utils/dateTime.js';
import { enrichInvoiceWithCalculations } from '../../utils/invoiceUtils.js';

export async function getSuppliers() {
  try {
    const res = await api.get('/suppliers');
    return { data: res.data || res || [], error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function createSupplier(supplierData) {
  try {
    const res = await api.post('/suppliers', supplierData);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function updateSupplier(supplierId, supplierData) {
  try {
    const res = await api.put(`/suppliers/${supplierId}`, supplierData);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function deleteSupplier(supplierId) {
  try {
    await api.delete(`/suppliers/${supplierId}`);
    return { data: {}, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function findOrCreateSupplier(supplierName) {
  try {
    const res = await api.get(`/suppliers/find-or-create?name=${encodeURIComponent(supplierName)}`);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function getSupplierInvoices(filters = {}) {
  try {
    const params = new URLSearchParams();
    if (filters.supplierId) params.set('supplierId', filters.supplierId);
    if (filters.invoiceType) params.set('invoiceType', filters.invoiceType);
    if (filters.startDate) params.set('startDate', normalizeDateToISO(filters.startDate) || filters.startDate);
    if (filters.endDate) params.set('endDate', normalizeDateToISO(filters.endDate) || filters.endDate);
    if (filters.month) params.set('month', filters.month);
    if (filters.year) params.set('year', filters.year);
    if (filters.limit) params.set('limit', filters.limit);
    const qs = params.toString();
    const path = qs ? `/suppliers/invoices?${qs}` : '/suppliers/invoices';
    const res = await api.get(path);
    const data = (res.data || res || []).map(r => enrichInvoiceWithCalculations(r));
    return { data, error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function createSupplierInvoice(invoiceData) {
  try {
    const res = await api.post('/suppliers/invoices', invoiceData);
    const data = enrichInvoiceWithCalculations(res.data || res);
    return { data, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function updateSupplierInvoice(id, invoiceData) {
  try {
    const res = await api.put(`/suppliers/invoices/${id}`, invoiceData);
    const data = enrichInvoiceWithCalculations(res.data || res);
    return { data, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function deleteSupplierInvoice(id) {
  try {
    await api.delete(`/suppliers/invoices/${id}`);
    return { data: {}, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function importSupplierInvoicesInBatch(invoicesData, batchId) {
  try {
    const res = await api.post('/suppliers/invoices/bulk', { invoices: invoicesData, batchId });
    const data = (res.data || []).map(r => enrichInvoiceWithCalculations(r));
    return { data, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function getMonthlySupplierPurchases(year, month) {
  try {
    const res = await api.get(`/suppliers/invoices/monthly/${year}/${month}`);
    const data = (res.data || []).map(r => enrichInvoiceWithCalculations(r));
    return { data, error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function getAllMonthlySupplierPurchases() {
  try {
    const res = await api.get('/suppliers/invoices/all-monthly');
    const data = (res.data || []).map(r => enrichInvoiceWithCalculations(r));
    return { data, error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function checkForDuplicateInvoice(supplierId, invoiceNumber, invoiceDate) {
  try {
    const res = await api.get(
      `/suppliers/check-duplicate?supplierId=${supplierId}&invoiceNumber=${encodeURIComponent(invoiceNumber)}&invoiceDate=${invoiceDate}`
    );
    return { data: enrichInvoiceWithCalculations(res.data || null), error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}
