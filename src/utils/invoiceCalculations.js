// Fórmula única del total de una factura de proveedor. Formularios, listado, transferencias, importación
// y Análisis calculan con esto: si cambia una regla, se cambia acá y en ningún otro lado.

export const DEFAULT_GROSS_INCOME_PCT = 4;

const num = (v) => parseFloat(v) || 0;

// MySQL devuelve los booleanos como 1/0.
const isYes = (v) => v === true || v === 'true' || v === 1 || v === '1';

// Manda el importe guardado (respeta los redondeos de la factura en papel). Si no hay, se calcula con el
// porcentaje, y si tampoco, se usan los campos viejos iva_21 / iva_10_5.
function ivaOf(invoice, net) {
  const iva = num(invoice.iva_amount)
    || (net * num(invoice.iva_percentage)) / 100
    || num(invoice.iva_21) + num(invoice.iva_10_5);
  // En una nota de crédito el IVA también resta, aunque se haya guardado en positivo.
  return net < 0 ? -Math.abs(iva) || 0 : iva;
}

/**
 * Desglose y total de una factura, venga de la base o de un formulario.
 * - Las notas de crédito van en negativo, con su IVA e IIBB también en negativo.
 * - El IIBB se calcula sobre el monto neto.
 * - El descuento es un porcentaje sobre el subtotal con impuestos y otros cargos.
 */
export function computeInvoiceTotals(invoice) {
  const net = num(invoice.net_amount);
  const otherCharges = num(invoice.other_charges);
  const discountPct = num(invoice.discount);
  const ivaPct = num(invoice.iva_percentage);
  const grossIncomePct = num(invoice.gross_income_percentage) || DEFAULT_GROSS_INCOME_PCT;

  const iva = ivaOf(invoice, net);
  const grossIncome = num(invoice.gross_income)
    || (isYes(invoice.apply_gross_income) ? (net * grossIncomePct) / 100 : 0);
  const subtotal = net + iva + grossIncome + otherCharges;
  const discountAmount = (subtotal * discountPct) / 100;
  const total = subtotal - discountAmount;

  return { net, otherCharges, discountPct, ivaPct, grossIncomePct, iva, grossIncome, subtotal, discountAmount, total };
}

export const calculateInvoiceTotal = (invoice) => computeInvoiceTotals(invoice).total;

/** IVA de una factura. En las notas de crédito es negativo. */
export const getInvoiceIvaAmount = (invoice) => computeInvoiceTotals(invoice).iva;
