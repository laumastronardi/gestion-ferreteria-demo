// Paso de una fila del Excel con error al formulario de corrección, y del formulario a la factura que se guarda.
import { DEFAULT_GROSS_INCOME_PCT, computeInvoiceTotals } from '../../utils/invoiceCalculations.js';

const num = (v) => parseFloat(v) || 0;

// La fila puede traer el porcentaje, solo el importe, o los campos viejos iva_21 / iva_10_5.
function ivaPercentageFromRow(row) {
  const importe = num(row.monto_iv);
  // Mismo criterio que la importación: un importe de IVA en 0 quiere decir "sin IVA".
  if (row.monto_iv != null && importe === 0) return '';

  const pct = num(row.iva_percentage) || (num(row.monto_factura) ? Math.abs(importe / num(row.monto_factura)) * 100 : 0);
  if (Math.abs(pct - 21) < 1 || num(row.iva_21) !== 0) return '21';
  if (Math.abs(pct - 10.5) < 1 || num(row.iva_10_5) !== 0) return '10.5';
  return '';
}

/** Fila del Excel -> campos del formulario. La fecha llega ya convertida a AAAA-MM-DD. */
export function rowToForm(row, invoiceDate, notes = '') {
  return {
    supplier_name: row.proveedor || '',
    invoice_number: row.nro_factura || '',
    invoice_date: invoiceDate || '',
    net_amount: row.monto_factura || '',
    iva_percentage: ivaPercentageFromRow(row),
    // El importe de la fila manda (redondeos, alícuotas mezcladas) hasta que se cambie el monto o el porcentaje.
    iva_amount: num(row.monto_iv) || '',
    discount: row.dcto || '',
    other_charges: row.otros || '',
    apply_gross_income: row.apply_gross_income === true,
    payment_status: row.payment_status || 'A pagar',
    payment_date: row.payment_date || '',
    notes,
  };
}

/** Formulario -> factura para la API. El descuento va en porcentaje, como en el resto de la app. */
export function buildCorrectedInvoice(form, supplierId) {
  const totals = computeInvoiceTotals(form);
  return {
    supplier_id: supplierId,
    invoice_number: String(form.invoice_number ?? '').trim(),
    invoice_date: form.invoice_date,
    net_amount: totals.net,
    iva_percentage: totals.ivaPct,
    iva_amount: totals.iva,
    apply_gross_income: form.apply_gross_income,
    gross_income_percentage: DEFAULT_GROSS_INCOME_PCT,
    discount: totals.discountPct,
    other_charges: totals.otherCharges,
    payment_status: form.payment_status,
    payment_date: form.payment_status === 'Pagado' ? form.payment_date || form.invoice_date : null,
    notes: form.notes,
  };
}
