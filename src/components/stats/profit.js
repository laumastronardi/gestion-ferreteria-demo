// El Resultado de Análisis: ventas menos el costo estimado de lo vendido, los sueldos y los gastos fijos.
// Funciones puras: reciben los datos ya cargados y el día de hoy. Las reglas están explicadas en
// docs/funcionalidades/analisis-simplificado.md.
import { addDays, formatDateDisplay } from '../../utils/dateTime';
import { DEFAULT_MARKUP_PCT } from '../../constants';
import { computePurchasesNetTotal, MAX_DAYS_WITHOUT_SALES } from './metrics';
import {
  isInProgress, isInRange, isWholeMonths, monthKey, monthName, monthRange, monthShares, previousRange, shiftMonth,
} from './periods';

const CHART_MONTHS = 12;

const sum = (rows, amountOf) => rows.reduce((total, row) => total + amountOf(row), 0);
const amountOf = (row) => parseFloat(row.amount) || 0;

/** Lo que costó la mercadería vendida, sacándole al precio el recargo del negocio. */
export const estimateCostOfSales = (sales) => sales / (1 + DEFAULT_MARKUP_PCT / 100);

// Sueldos y gastos fijos se cargan sobre el cierre del mes o a principios del siguiente: lo que falte en el mes en
// curso o en el anterior todavía se puede estar por cargar. En los más viejos, si falta es que falta.
const mayStillBeLoaded = (key, today) => key >= shiftMonth(monthKey(today), -1);

// El último mes con sueldos antes de `key`. Si ese mes está a medio cargar (menos recibos que el previo), el previo.
function lastLaborMonth(key, laborByMonth, today) {
  const [last, before] = Object.keys(laborByMonth).filter((k) => k < key && laborByMonth[k].count > 0).sort().reverse();
  const incomplete = last && before && mayStillBeLoaded(last, today) && laborByMonth[last].count < laborByMonth[before].count;
  return incomplete ? before : last;
}

function laborOfMonth(key, laborByMonth, today) {
  const loaded = laborByMonth[key];
  const lastLoaded = lastLaborMonth(key, laborByMonth, today);
  if (loaded?.count > 0) {
    const before = laborByMonth[lastLoaded]?.count || 0;
    const incomplete = mayStillBeLoaded(key, today) && loaded.count < before;
    return { amount: loaded.total, partial: incomplete ? { count: loaded.count, before, from: lastLoaded } : null };
  }
  if (mayStillBeLoaded(key, today) && lastLoaded) return { amount: laborByMonth[lastLoaded].total, estimatedFrom: lastLoaded };
  return { amount: 0, missing: true };
}

// El mes al que corresponde un gasto fijo: el que se eligió al cargarlo, aunque se haya pagado después. Los
// cargados sin ese dato cuentan en el mes en que se pagaron.
const expenseMonth = ({ subcategory, date }) => (/^\d{4}-\d{2}$/.test(subcategory || '') ? subcategory : date && monthKey(date));

/** Gastos fijos agrupados por mes y por nombre. Sin nombre, se agrupan por categoría. */
export function groupFixedExpenses(rows) {
  const byMonth = {};
  rows.forEach((row) => {
    const key = expenseMonth(row);
    if (!key) return;
    const label = row.description?.trim() || row.category;
    byMonth[key] ??= {};
    byMonth[key][label] ??= { label, category: row.category, amount: 0 };
    byMonth[key][label].amount += amountOf(row);
  });
  return byMonth;
}

// Se estiman solo los gastos de la lista de Gastos Fijos: un gasto puntual del mes pasado no se repite. Si el mes
// anterior también está a medio cargar, se parte de lo suyo ya estimado: si no, el 3/12 diciembre daría $0.
function fixedExpensesOfMonth(key, fixedByMonth, recurring, today) {
  const loaded = fixedByMonth[key] || {};
  const pending = mayStillBeLoaded(key, today)
    ? fixedExpensesOfMonth(shiftMonth(key, -1), fixedByMonth, recurring, today).filter((e) => recurring.has(e.label) && !loaded[e.label])
    : [];
  return [...Object.values(loaded), ...pending.map((e) => ({ ...e, estimated: true }))];
}

/** Ventas, costos y resultado de un período. `data` es lo que arma `prepareData`. */
export function computeProfit(data, range, today) {
  const ventas = sum(data.sales.filter((s) => isInRange(s.date, range)), amountOf);
  const compras = computePurchasesNetTotal(data.invoices.filter((i) => isInRange(i.invoice_date, range)));
  const months = monthShares(range, today).map(({ key, share }) => ({
    key,
    share,
    labor: laborOfMonth(key, data.laborByMonth, today),
    fixed: fixedExpensesOfMonth(key, data.fixedByMonth, data.recurring, today),
  }));

  const costoLaboral = sum(months, (m) => m.labor.amount * m.share);
  const gastosPorCategoria = {};
  months.forEach((m) => m.fixed.forEach((e) => {
    gastosPorCategoria[e.category] = (gastosPorCategoria[e.category] || 0) + e.amount * m.share;
  }));
  const gastosFijos = sum(Object.values(gastosPorCategoria), (amount) => amount);

  const costoVentas = estimateCostOfSales(ventas);
  const resultado = ventas - costoVentas - costoLaboral - gastosFijos;
  // Vender esto alcanza justo para pagar los sueldos y los gastos fijos.
  const ventasNecesarias = (costoLaboral + gastosFijos) / (1 - estimateCostOfSales(1));

  return {
    ventas,
    compras,
    costoVentas,
    costoLaboral,
    gastosFijos,
    gastosPorCategoria,
    resultado,
    resultadoConCompras: ventas - compras - costoLaboral - gastosFijos,
    margenPct: ventas > 0 ? (resultado / ventas) * 100 : null,
    ventasNecesarias,
    diferenciaEquilibrio: ventas - ventasNecesarias,
    months,
    hasMissingLabor: months.some((m) => m.labor.missing),
    hasEstimates: months.some((m) => m.labor.estimatedFrom || m.labor.partial || m.fixed.some((e) => e.estimated)),
  };
}

/** Avisos de lo que está estimado, para que nadie tome el resultado como definitivo. */
function describeEstimates(profit, today) {
  const notes = [];
  profit.months.forEach(({ key, labor, fixed }) => {
    const month = monthName(key, today);
    if (labor.estimatedFrom) {
      notes.push(`Los sueldos de ${month} están estimados con los de ${monthName(labor.estimatedFrom, today)}, porque todavía no hay recibos.`);
    }
    if (labor.partial) {
      const { count, before, from } = labor.partial;
      notes.push(`En ${month} hay ${count} recibo${count === 1 ? '' : 's'} de sueldo; en ${monthName(from, today)} fueron ${before}.`);
    }
    const estimated = fixed.filter((e) => e.estimated).map((e) => e.label);
    if (estimated.length) {
      notes.push(`Gastos fijos de ${month} que faltan cargar, estimados con los últimos cargados: ${estimated.join(', ')}.`);
    }
  });
  return notes;
}

// Hay ventas desde el principio del período: si no, el porcentaje compararía contra un período a medio cargar.
function hasFullSales(sales, range) {
  const limit = addDays(range.startDate, MAX_DAYS_WITHOUT_SALES);
  return sales.some((s) => isInRange(s.date, range) && s.date <= limit);
}

/** El mismo cálculo sobre otro período, o null si no tiene datos completos para comparar. */
function computeComparison(data, range, today, current, closedMonths) {
  if (!hasFullSales(data.sales, range)) return null;
  const other = computeProfit(data, range, today);
  // Fuera de los meses cerrados, o con costos estimados, comparar resultados diría que mejoró o empeoró sin que sea cierto.
  // Tampoco si uno de los dos tiene meses sin ningún gasto fijo: antes no se cargaban.
  const withoutFixed = (p) => p.months.some((m) => !m.fixed.length);
  const solid = closedMonths
    && ![current, other].some((p) => p.hasEstimates || p.hasMissingLabor)
    && withoutFixed(current) === withoutFixed(other);
  return { range, ventas: other.ventas, resultado: solid ? other.resultado : null };
}

/** Ventas y resultado de los últimos 12 meses, sin depender del período elegido. */
export function computeMonthlyHistory(data, today) {
  const firstSale = firstDay(data.sales);
  if (!firstSale) return [];
  const current = monthKey(today);
  const history = [];
  for (let i = CHART_MONTHS - 1; i >= 0; i -= 1) {
    const key = shiftMonth(current, -i);
    if (key < monthKey(firstSale)) continue;
    const range = monthRange(key);
    const profit = computeProfit(data, clipToSales(range, data.sales, today), today);
    history.push({
      key,
      inProgress: isInProgress(range, today),
      ventas: profit.ventas,
      // Sin los sueldos, el resultado de ese mes no significa nada.
      resultado: profit.hasMissingLabor ? null : profit.resultado,
      estimated: !profit.hasMissingLabor && profit.hasEstimates,
    });
  }
  return history;
}

const firstDay = (sales) => sales.reduce((min, s) => (s.date && (!min || s.date < min) ? s.date : min), null);

// Arranca con las ventas: antes hay sueldos o facturas cargados, y sin ventas darían pérdidas que no son. Si las
// ventas empiezan con el mes, se toma el mes entero.
function firstDayWithSales(sales, today) {
  const first = firstDay(sales) || today;
  const monthStart = `${monthKey(first)}-01`;
  return first <= addDays(monthStart, MAX_DAYS_WITHOUT_SALES) || first === today ? monthStart : first;
}

// Un período que empieza antes que las ventas cargadas ("Este año", si empezaron en octubre) se cuenta desde ellas.
function clipToSales(range, sales, today) {
  if (!firstDay(sales)) return range;
  const start = firstDayWithSales(sales, today);
  return range.startDate < start && start <= range.endDate ? { ...range, startDate: start } : range;
}

/** "Todo", o un rango sin alguna de sus puntas: desde que hay ventas cargadas y hasta fin de este mes. */
export function resolveRange({ startDate, endDate }, sales, today) {
  return {
    startDate: startDate || firstDayWithSales(sales, today),
    endDate: endDate || monthRange(monthKey(today)).endDate,
  };
}

/** Deja los datos cargados listos para calcular. */
export function prepareData({ sales, invoices, laborByMonth, fixedExpenses, templates }) {
  return {
    sales,
    invoices,
    laborByMonth,
    fixedByMonth: groupFixedExpenses(fixedExpenses),
    recurring: new Set(templates.map((t) => t.label.trim())),
  };
}

// Avisa si el período se cuenta desde más tarde de lo que se eligió. Con "Todo", solo si quedaron facturas afuera.
function describeStart(data, selected, range) {
  const clipped = selected.startDate
    ? selected.startDate < range.startDate
    : data.invoices.some((i) => i.invoice_date < range.startDate);
  return clipped ? [`Se cuenta desde el ${formatDateDisplay(range.startDate)}, cuando empiezan las ventas cargadas. Las facturas y los sueldos de antes no entran.`] : [];
}

/** Todo lo que la pantalla necesita saber del resultado de un período. */
export function analyzePeriod(data, selected, today) {
  const chosenRange = resolveRange(selected, data.sales, today);
  const range = clipToSales(chosenRange, data.sales, today);
  const profit = computeProfit(data, range, today);
  const inProgress = isInProgress(range, today);
  return {
    ...profit,
    range,
    chosenRange, // sin recortar: el IVA no depende de desde cuándo hay ventas cargadas
    inProgress,
    previous: computeComparison(data, previousRange(range, today), today, profit, isWholeMonths(range) && !inProgress),
    monthsWithoutLabor: profit.months.filter((m) => m.labor.missing).map((m) => monthName(m.key, today)),
    notes: [...describeEstimates(profit, today), ...describeStart(data, selected, range)],
  };
}
