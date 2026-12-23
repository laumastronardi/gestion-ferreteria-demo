import { mapPayment, describeUnmapped } from './mapping.js';

export const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

// Crear un formateador es lo más caro de Intl: se arma uno por zona y se reutiliza.
const formatters = new Map();
function formatter(locale, timeZone, options) {
  const key = `${locale}|${timeZone}`;
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat(locale, { timeZone, ...options }));
  return formatters.get(key);
}

/**
 * Desfasaje de una zona horaria respecto de UTC, en ms, para un instante dado.
 * Positivo si la zona va adelantada. Se calcula con Intl para no depender de
 * ninguna librería de fechas ni hardcodear UTC-3.
 */
function tzOffsetMs(utcMs, timeZone) {
  // Intl formatea con precisión de segundo, así que la comparación se hace contra
  // el instante truncado: si no, los milisegundos se restarían del offset y un
  // rango que termina en 23:59:59.999 se correría al día siguiente.
  const truncated = Math.floor(utcMs / 1000) * 1000;

  const parts = formatter('en-US', timeZone, {
    hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(truncated));

  const get = (type) => Number(parts.find(p => p.type === type).value);
  // hour puede venir como 24 a medianoche en algunas runtimes
  const asUtc = Date.UTC(
    get('year'), get('month') - 1, get('day'),
    get('hour') % 24, get('minute'), get('second')
  );
  return asUtc - truncated;
}

/**
 * Convierte una fecha/hora local de una zona a epoch ms.
 * Doble pasada para resolver bien los bordes de cambio de horario.
 *
 * @param {string} dateStr - 'YYYY-MM-DD'
 * @param {string} timeStr - 'HH:MM:SS.mmm'
 */
export function zonedTimeToUtcMs(dateStr, timeStr, timeZone = DEFAULT_TIMEZONE) {
  const naive = Date.parse(`${dateStr}T${timeStr}Z`);
  const firstPass = naive - tzOffsetMs(naive, timeZone);
  return naive - tzOffsetMs(firstPass, timeZone);
}

/**
 * epoch ms -> 'YYYY-MM-DD' en la zona indicada.
 *
 * Esto es lo que evita el bug más caro de la integración: `createdTime` viene en
 * UTC, así que una venta de las 21:30 en Argentina cae al día siguiente si se
 * formatea sin zona, y termina imputada al día equivocado.
 */
export function toLocalDate(utcMs, timeZone = DEFAULT_TIMEZONE) {
  // en-CA formatea como YYYY-MM-DD, que es justo el formato de la columna DATE
  return formatter('en-CA', timeZone, {
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(utcMs));
}

/** Rango [desde, hasta] de fechas locales -> límites en epoch ms para filtrar en Clover. */
export function dayRangeToMs(startDate, endDate, timeZone = DEFAULT_TIMEZONE) {
  return {
    startMs: zonedTimeToUtcMs(startDate, '00:00:00.000', timeZone),
    endMs: zonedTimeToUtcMs(endDate, '23:59:59.999', timeZone),
  };
}

/** Devoluciones de un pago, tanto expandidas (`{elements}`) como en array plano. */
function refundsOf(payment) {
  const r = payment?.refunds;
  if (!r) return [];
  if (Array.isArray(r)) return r;
  return Array.isArray(r.elements) ? r.elements : [];
}

/**
 * Monto neto del pago en centavos: lo cobrado menos lo devuelto.
 *
 * Las devoluciones se imputan al día de la venta original (no al día en que se
 * hicieron), que es lo que hace que el total de un día cerrado no se mueva.
 */
export function netAmountCents(payment) {
  const refunded = refundsOf(payment).reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
  return (Number(payment.amount) || 0) - refunded;
}

/** Un pago cuenta sólo si se cobró de verdad. */
export function isCountable(payment) {
  return payment?.result === 'SUCCESS' && payment?.voided !== true;
}

export function buildExternalRef(date, paymentMethod, cardType) {
  return `clover:${date}:${paymentMethod}:${cardType || '-'}`;
}

/**
 * Agrupa los pagos de Clover en un total por (fecha local, método, tipo de tarjeta).
 *
 * Los pagos de todos los posnets van juntos al mismo total: por eso el
 * external_ref no lleva el posnet, y las filas guardadas antes de que hubiera un
 * segundo posnet se actualizan en vez de duplicarse.
 *
 * Función pura. Suma en centavos (enteros) y divide por 100 recién al final, para
 * no arrastrar error de punto flotante en totales de millones.
 *
 * @returns {{ buckets: Array, stats: object, unmapped: Array }}
 */
export function aggregateDailyTotals(payments, { timezone = DEFAULT_TIMEZONE } = {}) {
  const totals = new Map();
  const unmapped = new Map();
  const stats = { received: payments.length, counted: 0, skipped: 0, ignored: 0, refunded: 0 };

  for (const payment of payments) {
    if (!isCountable(payment)) {
      stats.skipped++;
      continue;
    }

    const mapped = mapPayment(payment);
    if (!mapped) {
      stats.ignored++;   // efectivo u otro tender marcado para ignorar
      continue;
    }

    if (!mapped.known) {
      const info = describeUnmapped(payment);
      const key = `${info.posnet}|${info.tender_id}|${info.tender_label_key}`;
      const prev = unmapped.get(key) || { ...info, count: 0, amount_cents: 0 };
      prev.count++;
      prev.amount_cents += netAmountCents(payment);
      unmapped.set(key, prev);
    }

    const date = toLocalDate(Number(payment.createdTime), timezone);
    const key = `${date}|${mapped.payment_method}|${mapped.card_type || ''}`;
    const bucket = totals.get(key) || {
      date,
      payment_method: mapped.payment_method,
      card_type: mapped.card_type,
      amount_cents: 0,
      payments: 0,
    };
    bucket.amount_cents += netAmountCents(payment);
    bucket.payments++;
    totals.set(key, bucket);

    stats.counted++;
    if (refundsOf(payment).length) stats.refunded++;
  }

  const buckets = [...totals.values()]
    .map(b => ({
      date: b.date,
      payment_method: b.payment_method,
      card_type: b.card_type,
      amount: b.amount_cents / 100,
      payments: b.payments,
      external_ref: buildExternalRef(b.date, b.payment_method, b.card_type),
    }))
    // los montos en cero no aportan nada y ensucian la lista de ventas
    .filter(b => b.amount !== 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.payment_method.localeCompare(b.payment_method));

  stats.total_amount = buckets.reduce((acc, b) => acc + b.amount, 0);

  return { buckets, stats, unmapped: [...unmapped.values()] };
}
