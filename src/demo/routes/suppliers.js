/** Proveedores y sus facturas. Es lo único que también opera el rol empleado. */
import { calculateInvoiceType } from '../../services/suppliers/types.js';
import { byId, fail, inRange, insert, newestFirst, now, num, pick, remove } from '../helpers.js';

const isPaid = (status) => String(status || '').trim().toLowerCase() === 'pagado';

const supplierOf = (body) => ({
  name: (body.name || '').trim(), cuit: body.cuit || null, cbu: body.cbu || null, address: body.address || null,
  contact_info: body.contact_info || {}, payment_term_days: num(body.payment_term_days), discount: num(body.discount),
});

export const invoiceOf = (body) => ({
  supplier_id: Number(body.supplier_id), invoice_number: body.invoice_number, invoice_date: body.invoice_date,
  net_amount: num(body.net_amount), iva_percentage: num(body.iva_percentage), iva_amount: num(body.iva_amount),
  apply_gross_income: body.apply_gross_income ? 1 : 0, gross_income_percentage: num(body.gross_income_percentage) || 4,
  discount: num(body.discount), other_charges: num(body.other_charges), notes: body.notes || null,
  invoice_type: calculateInvoiceType(num(body.net_amount)), payment_status: body.payment_status || 'A pagar',
  payment_date: isPaid(body.payment_status) ? body.payment_date || null : null,
});

const withSupplier = (db) => {
  const suppliers = new Map(db.suppliers.map((s) => [s.id, pick(s, ['id', 'name', 'payment_term_days', 'cuit', 'cbu', 'address', 'contact_info'])]));
  return (invoice) => ({ ...invoice, suppliers: suppliers.get(invoice.supplier_id) });
};
const createSupplier = (db, body) => insert(db, 'suppliers', { ...supplierOf(body), active: 1 });
const byDate = newestFirst('invoice_date');

export const supplierRoutes = [
  ['GET', /^\/suppliers$/, ({ db }) => {
    const counts = new Map();
    db.invoices.forEach((i) => counts.set(i.supplier_id, (counts.get(i.supplier_id) || 0) + 1));
    return {
      data: db.suppliers.filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name, 'es'))
        .map((s) => ({ ...s, invoice_count: counts.get(s.id) || 0 })),
      error: null,
    };
  }],
  ['GET', /^\/suppliers\/find-or-create$/, ({ db, q }) => {
    const name = (q.get('name') || '').trim();
    const found = db.suppliers.find((s) => s.active && s.name.toLowerCase() === name.toLowerCase());
    return { data: found || createSupplier(db, { name }), error: null };
  }],
  ['GET', /^\/suppliers\/check-duplicate$/, ({ db, q }) => ({
    data: db.invoices.find((i) => String(i.supplier_id) === q.get('supplierId')
      && i.invoice_number === q.get('invoiceNumber') && i.invoice_date === q.get('invoiceDate')) || null,
    error: null,
  })],
  ['POST', /^\/suppliers$/, ({ db, body }) => ({ data: createSupplier(db, body), error: null })],
  ['PUT', /^\/suppliers\/(\d+)$/, ({ db, params: [id], body }) =>
    ({ data: Object.assign(byId(db.suppliers, id) || fail(404, 'No encontrado'), supplierOf(body), { updated_at: now() }), error: null })],
  ['DELETE', /^\/suppliers\/(\d+)$/, ({ db, params: [id] }) => {
    const n = db.invoices.filter((i) => String(i.supplier_id) === id).length;
    if (n) fail(400, `No se puede eliminar: el proveedor tiene ${n} factura(s) asociada(s). Eliminá las facturas primero.`);
    remove(db, 'suppliers', id);
    return { data: {}, error: null };
  }],

  ['GET', /^\/suppliers\/invoices$/, ({ db, q }) => {
    const month = q.get('month') && q.get('year') ? `${q.get('year')}-${q.get('month').padStart(2, '0')}` : '';
    const rows = db.invoices
      .filter((i) => (!q.get('supplierId') || String(i.supplier_id) === q.get('supplierId'))
        && (!q.get('invoiceType') || i.invoice_type === q.get('invoiceType'))
        && inRange(i.invoice_date, q.get('startDate'), q.get('endDate')) && i.invoice_date.startsWith(month))
      .sort(newestFirst('created_at'));
    return { data: rows.slice(0, Number(q.get('limit')) || rows.length).map(withSupplier(db)), error: null };
  }],
  ['GET', /^\/suppliers\/invoices\/monthly\/(\d+)\/(\d+)$/, ({ db, params: [year, month] }) => ({
    data: db.invoices.filter((i) => i.invoice_date.startsWith(`${year}-${month.padStart(2, '0')}`)).sort(byDate).map(withSupplier(db)), error: null,
  })],
  ['GET', /^\/suppliers\/invoices\/all-monthly$/, ({ db }) => ({ data: [...db.invoices].sort(byDate).map(withSupplier(db)), error: null })],
  ['POST', /^\/suppliers\/invoices$/, ({ db, body }) =>
    ({ data: withSupplier(db)(insert(db, 'invoices', { ...invoiceOf(body), import_batch_id: body.import_batch_id || null })), error: null })],
  ['POST', /^\/suppliers\/invoices\/bulk$/, ({ db, body }) => ({
    data: (body.invoices || []).map((i) => insert(db, 'invoices', { ...invoiceOf(i), import_batch_id: body.batchId || null })), error: null,
  })],
  ['PUT', /^\/suppliers\/invoices\/(\d+)$/, ({ db, params: [id], body }) => ({
    data: withSupplier(db)(Object.assign(byId(db.invoices, id) || fail(404, 'No encontrado'), invoiceOf(body), { updated_at: now() })), error: null,
  })],
  ['DELETE', /^\/suppliers\/invoices\/(\d+)$/, ({ db, params: [id] }) => {
    remove(db, 'invoices', id);
    return { data: {}, error: null };
  }],
];
