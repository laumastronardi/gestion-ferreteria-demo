// Funciones puras de cálculo de métricas para la vista de Análisis. El resultado del período está en profit.js.
// Separadas del hook para mantenerlo enfocado en la carga de datos y poder testearlas aisladas.
import { calculateInvoiceTotal } from '../../utils/invoiceCalculations';
import { getInvoicePaymentStatus } from '../../utils/paymentTerms';
import { createSafeDate } from '../../utils/dateTime';
import { EXPENSE_CATEGORIES } from '../../services/dailyTransactionsApi';

// Si las primeras ventas de un período aparecen después de estos días, es que faltan datos (antes no se cargaban).
export const MAX_DAYS_WITHOUT_SALES = 7;

// Total neto de compras (facturas - notas de crédito).
export function computePurchasesNetTotal(invoices) {
  if (!invoices?.length) return 0;
  let facturas = 0;
  let notasCredito = 0;
  invoices.forEach((inv) => {
    if (parseFloat(inv.net_amount || 0) < 0) notasCredito += Math.abs(calculateInvoiceTotal(inv));
    else facturas += calculateInvoiceTotal(inv);
  });
  return facturas - notasCredito;
}

// Proyección de cierre del mes actual, con estacionalidad cuando hay historia
// del mismo mes un año atrás; cae a run-rate lineal (marcado explícitamente) si no.
// `sales` son todas las ventas cargadas: acá se separan las de este mes y las del mismo mes del año pasado.
export function computeSeasonalProjection(sales, today) {
  const now = createSafeDate(today);
  const y = now.getFullYear();
  const m = now.getMonth();
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(y, m + 1, 0).getDate();

  let sumMonth = 0;
  (sales || []).forEach((s) => {
    const d = createSafeDate(s.date);
    if (d && d.getFullYear() === y && d.getMonth() === m) sumMonth += parseFloat(s.amount || 0);
  });
  // El último día ya no hay nada que proyectar: daría lo mismo que lo vendido.
  if (sumMonth <= 0 || dayOfMonth === daysInMonth) return null;

  let lastYearTotal = 0;
  let lastYearToDate = 0;
  let firstDayLastYear = Infinity;
  (sales || []).forEach((s) => {
    const d = createSafeDate(s.date);
    if (d && d.getFullYear() === y - 1 && d.getMonth() === m) {
      firstDayLastYear = Math.min(firstDayLastYear, d.getDate());
      const amt = parseFloat(s.amount || 0);
      lastYearTotal += amt;
      if (d.getDate() <= dayOfMonth) lastYearToDate += amt;
    }
  });

  // Con ese mes cargado a medias, la proporción saldría cualquier cosa.
  if (firstDayLastYear <= MAX_DAYS_WITHOUT_SALES && lastYearToDate > 0) {
    const seasonalFactor = lastYearTotal / lastYearToDate;
    return { sumMonth, projected: sumMonth * seasonalFactor, method: 'seasonal' };
  }

  return { sumMonth, projected: (sumMonth / dayOfMonth) * daysInMonth, method: 'linear' };
}

const UPCOMING_LIMIT = 5;

// Deuda pendiente, separada por vencimiento. Las listas van aparte para que las vencidas no tapen lo que está por
// vencer. Las notas de crédito no son deuda: no suman ni se cuentan.
export function computePending(pendingInvoices) {
  const group = () => ({ amount: 0, count: 0, items: [] });
  const result = { overdue: group(), dueSoon: group(), future: group() };
  pendingInvoices.forEach((inv) => {
    const amount = calculateInvoiceTotal(inv);
    if (amount <= 0) return;
    const ps = getInvoicePaymentStatus(inv);
    const target = { overdue: result.overdue, due_soon: result.dueSoon }[ps.status] || result.future;
    target.amount += amount;
    target.count += 1;
    target.items.push({
      id: inv.id,
      supplierName: inv.suppliers?.name || 'Sin nombre',
      invoiceNumber: inv.invoice_number,
      amount,
      dueDate: ps.dueDate,
      status: ps.status,
      daysOverdue: ps.daysOverdue,
    });
  });
  [result.overdue, result.dueSoon, result.future].forEach((g) => g.items.sort((a, b) => a.dueDate - b.dueDate));
  result.future.items = result.future.items.slice(0, UPCOMING_LIMIT);
  return result;
}

const TOP_EXPENSES = 10;

/** En qué se fue la plata, de mayor a menor: los más grandes y, en un solo renglón, el resto. */
export function computeExpenseRanking(invoices, { costoLaboral, gastosPorCategoria, months }) {
  const bySupplier = {};
  invoices.forEach((inv) => {
    const name = inv.suppliers?.name || 'Sin nombre';
    bySupplier[name] = (bySupplier[name] || 0) + calculateInvoiceTotal(inv); // las notas de crédito restan
  });

  const rows = [
    ...Object.entries(bySupplier).map(([label, amount]) => ({ key: `proveedor-${label}`, label, amount })),
    ...Object.entries(gastosPorCategoria).map(([category, amount]) => ({
      key: `gasto-${category}`,
      label: EXPENSE_CATEGORIES[category] || category,
      amount,
      estimated: months.some((m) => m.fixed.some((e) => e.estimated && e.category === category)),
    })),
    { key: 'sueldos', label: 'Sueldos', amount: costoLaboral, estimated: months.some((m) => m.labor.estimatedFrom) },
  ].filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount);

  const total = rows.reduce((sum, r) => sum + r.amount, 0);
  const rest = rows.slice(TOP_EXPENSES);
  const shown = rows.slice(0, TOP_EXPENSES);
  if (rest.length) {
    shown.push({ key: 'otros', label: `Otros (${rest.length} más)`, amount: rest.reduce((sum, r) => sum + r.amount, 0), isRest: true });
  }
  return shown.map((r) => ({ ...r, pct: (r.amount / total) * 100 }));
}
