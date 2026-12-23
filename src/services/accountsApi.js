import { api, USE_LOCAL } from '../api/client.js';

/**
 * Cliente del módulo de cuentas corrientes (/api/accounts).
 * Los errores del API traen `status` y `body` (con `fields` en los 400 de validación).
 */

export const MAX_PDF_BYTES = 10 * 1024 * 1024;

// ---------------------------------------------------------------- clientes

export async function listCustomers({ includeInactive = false } = {}) {
  const res = await api.get(`/accounts/customers${includeInactive ? '?include_inactive=1' : ''}`);
  return res.data || [];
}

export async function createCustomer(customer) {
  const res = await api.post('/accounts/customers', customer);
  return res.data;
}

export async function updateCustomer(id, customer) {
  const res = await api.put(`/accounts/customers/${id}`, customer);
  return res.data;
}

// ---------------------------------------------------------------- operaciones

export async function listOperations({ status, customerId } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (customerId) params.set('customer_id', customerId);
  const qs = params.toString();
  const res = await api.get(`/accounts/operations${qs ? `?${qs}` : ''}`);
  return res.data || [];
}

/** Resumen para cobrar: { totals, by_customer[] } con receivable / overdue / due_soon ({ amount, count }). */
export async function getAccountsSummary() {
  const res = await api.get('/accounts/summary');
  return res.data;
}

export async function createOperation(operation) {
  const res = await api.post('/accounts/operations', operation);
  return res.data;
}

export async function approveOperation(id) {
  const res = await api.post(`/accounts/operations/${id}/approve`);
  return res.data;
}

/** Detalle para el panel de cobros: { operation, invoices, payments, defaults }. */
export async function getOperationDetail(id) {
  const res = await api.get(`/accounts/operations/${id}`);
  return res.data;
}

// ---------------------------------------------------------------- cobros (Etapa 2)
// Las escrituras sobre una operación existente devuelven el detalle actualizado.

/** Adjuntar factura a una operación aprobada. */
export async function attachInvoice(operationId, invoice) {
  const res = await api.post(`/accounts/operations/${operationId}/invoices`, invoice);
  return res.data;
}

/** "Nueva factura": crea una operación de origen factura y devuelve la fila del listado. */
export async function createInvoiceOperation(invoice) {
  const res = await api.post('/accounts/invoices', invoice);
  return res.data;
}

export async function voidInvoice(invoiceId) {
  const res = await api.post(`/accounts/invoices/${invoiceId}/void`);
  return res.data;
}

export async function registerPayment(operationId, payment) {
  const res = await api.post(`/accounts/operations/${operationId}/payments`, payment);
  return res.data;
}

export async function voidPayment(paymentId) {
  const res = await api.post(`/accounts/payments/${paymentId}/void`);
  return res.data;
}

/** URL firmada (5 min) para abrir el PDF de una factura: { url, expiresAt }. */
export async function getInvoicePdfUrl(invoiceId) {
  return api.get(`/accounts/invoices/${invoiceId}/pdf`);
}

/** URL firmada (5 min) para abrir el PDF de una versión: { url, expiresAt }. */
export async function getVersionPdfUrl(versionId) {
  return api.get(`/accounts/versions/${versionId}/pdf`);
}

// ---------------------------------------------------------------- envío

/** { mail_configured }: si el servidor puede mandar mails. */
export async function getSendStatus() {
  const res = await api.get('/accounts/send/status');
  return res.data || { mail_configured: false };
}

/** Manda el PDF adjunto por mail. document: 'presupuesto' (id de versión) | 'factura' (id de factura). */
export async function sendDocumentMail({ document, id, to, message }) {
  const res = await api.post('/accounts/send/mail', { document, id, to, message });
  return res.data;
}

/** Descarga el PDF (por la URL firmada) como File, para compartirlo desde el dispositivo. */
export async function fetchDocumentFile({ document, id, fileName, signal }) {
  const { url } = document === 'factura' ? await getInvoicePdfUrl(id) : await getVersionPdfUrl(id);
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('No se pudo descargar el PDF');
  const blob = await r.blob();
  return new File([blob], fileName, { type: 'application/pdf' });
}

// ---------------------------------------------------------------- configuración

export async function getSettings() {
  const res = await api.get('/accounts/settings');
  return res.data || [];
}

export async function updateSetting(key, value) {
  const res = await api.put(`/accounts/settings/${encodeURIComponent(key)}`, { value });
  return res.data;
}

// ---------------------------------------------------------------- subida de PDFs

/** Validación previa en el navegador (el servidor y S3 la repiten). Devuelve un mensaje o null. */
export function checkPdfFile(file, missingMsg = 'Elegí el PDF del presupuesto') {
  if (!file) return missingMsg;
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) return 'El archivo tiene que ser un PDF';
  if (file.size <= 0) return 'El archivo está vacío';
  if (file.size > MAX_PDF_BYTES) return 'El PDF no puede pesar más de 10 MB';
  return null;
}

/**
 * Sube el PDF directo a S3 con un presigned POST y resuelve con la clave.
 * Va por XHR (no por `api`) para reportar progreso, y sin Content-Type JSON
 * ni Authorization: S3 rechaza headers de auth extra.
 *
 * @param {File} file
 * @param {'presupuestos' | 'facturas'} kind carpeta de destino en S3
 * @param {{ onProgress?: (pct: number) => void, signal?: AbortSignal }} opts
 */
export async function uploadAccountsPdf(file, kind, { onProgress, signal } = {}) {
  if (USE_LOCAL) {
    const { storePdf } = await import('../demo/localApi.js');
    const key = await storePdf(file, kind);
    onProgress?.(100);
    return key;
  }

  const { url, fields, key } = await api.post('/accounts/uploads', { filename: file.name, size: file.size, kind });

  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  form.append('file', file); // S3 exige que el archivo sea el último campo

  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error('S3 rechazó el PDF. Verificá que sea un PDF de hasta 10 MB.'));
    };
    xhr.onerror = () => reject(new Error('No se pudo subir el PDF. Revisá la conexión y probá de nuevo.'));
    xhr.onabort = () => reject(Object.assign(new Error('Subida cancelada'), { name: 'AbortError' }));
    if (signal) {
      if (signal.aborted) return xhr.abort();
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(form);
  });

  onProgress?.(100);
  return key;
}

/** PDF de presupuesto (Etapa 1). */
export function uploadBudgetPdf(file, opts) {
  return uploadAccountsPdf(file, 'presupuestos', opts);
}
