/**
 * Saldo, split de efectivo, próximo vencimiento y estados de una operación.
 * Funciones puras (sin base ni S3), testeables con vitest.
 *
 * Todo el dinero se maneja en CENTAVOS ENTEROS para no arrastrar errores de
 * punto flotante; la conversión desde/hacia DECIMAL(14,2) se hace en el borde
 * (toCents / fromCents).
 *
 * Fechas: siempre strings 'YYYY-MM-DD'. Se comparan como strings (el formato
 * ordena igual que la fecha) y se suman en UTC para no correrse por zona horaria.
 */

const TZ = 'America/Argentina/Buenos_Aires';

/** 123.45 | "123.45" -> 12345. null/'' -> 0. */
export function toCents(v) {
  if (v == null || v === '') return 0;
  return Math.round(Number(v) * 100);
}

export function fromCents(c) {
  return Math.round(c) / 100;
}

/**
 * Divide lo que cancela un pago en efectivo entre lo cobrado y el descuento.
 * El redondeo cae en el efectivo y el descuento absorbe la diferencia, así la
 * suma siempre cierra: cashCents + discountCents === settleCents.
 */
export function cashSplit(settleCents, pct) {
  const p = Number(pct) || 0;
  const cashCents = Math.round((settleCents * (100 - p)) / 100);
  return { cashCents, discountCents: settleCents - cashCents };
}

const isActive = (r) => !r.voided_at;

/**
 * Saldo sobre los registros activos. `invoices[].amount` y
 * `payments[].amount_settled` en pesos (como vienen de la base).
 * amount_settled = cash_amount + discount_amount, así que "pagado + descuentos"
 * es directamente la suma de amount_settled.
 */
export function computeBalance(invoices = [], payments = []) {
  const invoicedCents = invoices.filter(isActive).reduce((s, i) => s + toCents(i.amount), 0);
  const settledCents = payments.filter(isActive).reduce((s, p) => s + toCents(p.amount_settled), 0);
  return { invoicedCents, settledCents, balanceCents: invoicedCents - settledCents };
}

/** Orden de cobro: por vencimiento (las sin vencimiento al final), después por fecha e id. */
export function byDueOrder(a, b) {
  const da = a.due_date ? String(a.due_date).slice(0, 10) : null;
  const db = b.due_date ? String(b.due_date).slice(0, 10) : null;
  if (da !== db) {
    if (da == null) return 1;
    if (db == null) return -1;
    return da < db ? -1 : 1;
  }
  const ia = String(a.invoice_date || '').slice(0, 10);
  const ib = String(b.invoice_date || '').slice(0, 10);
  if (ia !== ib) return ia < ib ? -1 : 1;
  return (a.id || 0) - (b.id || 0);
}

/**
 * Cada pago está asociado a una factura (`payments[].invoice_id`). Devuelve,
 * por id de factura activa, lo pagado y su saldo en centavos. Los pagos
 * anulados no cuentan.
 */
export function invoiceBalances(invoices = [], payments = []) {
  const paid = new Map();
  for (const p of payments.filter(isActive)) {
    paid.set(p.invoice_id, (paid.get(p.invoice_id) || 0) + toCents(p.amount_settled));
  }
  const out = new Map();
  for (const inv of invoices.filter(isActive)) {
    const paidCents = paid.get(inv.id) || 0;
    out.set(inv.id, { paidCents, balanceCents: toCents(inv.amount) - paidCents });
  }
  return out;
}

/**
 * Próximo vencimiento ('YYYY-MM-DD'): el más cercano entre las facturas activas
 * que todavía tienen saldo. Null si no queda ninguna impaga con vencimiento.
 */
export function nextDueDate(invoices = [], payments = []) {
  const balances = invoiceBalances(invoices, payments);
  const pending = invoices
    .filter((i) => isActive(i) && i.due_date && balances.get(i.id)?.balanceCents > 0)
    .sort(byDueOrder);
  return pending.length ? String(pending[0].due_date).slice(0, 10) : null;
}

/**
 * Hito persistido después de cualquier escritura de facturas o pagos:
 * sin facturas activas vuelve a `aprobada` (una operación de origen factura
 * nunca se queda sin facturas: la regla de anulación lo impide, pero por las
 * dudas se deja en `facturada`); saldo ≤ 0 → `pagada`; si no → `facturada`.
 */
export function persistedStatusFor({ origin, activeInvoices, balanceCents }) {
  if (!activeInvoices) return origin === 'factura' ? 'facturada' : 'aprobada';
  return balanceCents <= 0 ? 'pagada' : 'facturada';
}

/**
 * Estado que ve el usuario. Solo para clientes `plazo`, operaciones
 * `facturada` con saldo y con próximo vencimiento: `vencida` si hoy ya pasó
 * el vencimiento, `por_vencer` si faltan `thresholdDays` días o menos.
 * En cualquier otro caso, el estado persistido.
 */
export function displayStatus({ status, paymentType, nextDue, balanceCents, today, thresholdDays }) {
  if (status !== 'facturada' || paymentType !== 'plazo' || !nextDue || !(balanceCents > 0)) return status;
  if (today > nextDue) return 'vencida';
  if (today >= addDays(nextDue, -(Number(thresholdDays) || 0))) return 'por_vencer';
  return status;
}

/** 'YYYY-MM-DD' + n días corridos (n puede ser negativo). */
export function addDays(ymd, n) {
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Number(n)));
  return dt.toISOString().slice(0, 10);
}

const todayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Fecha de hoy en Argentina ('YYYY-MM-DD'), aunque el servidor corra en UTC. */
export function todayAr(now = new Date()) {
  return todayFormatter.format(now);
}

/**
 * Totales para cobrar a partir de operaciones con saldo pendiente (ya filtradas,
 * con customer_id, balance y display_status): por cobrar, vencido y por vencer,
 * cada uno con importe y cantidad, en total y por cliente. Suma en centavos.
 */
export function summarizeReceivables(ops) {
  const empty = () => ({
    receivable: { amount: 0, count: 0 },
    overdue: { amount: 0, count: 0 },
    due_soon: { amount: 0, count: 0 },
  });
  const add = (bucket, cents) => {
    bucket.amount += cents;
    bucket.count += 1;
  };
  const totals = empty();
  const byCustomer = new Map();
  for (const op of ops) {
    if (!byCustomer.has(op.customer_id)) byCustomer.set(op.customer_id, { customer_id: op.customer_id, ...empty() });
    const cents = toCents(op.balance);
    for (const target of [totals, byCustomer.get(op.customer_id)]) {
      add(target.receivable, cents);
      if (op.display_status === 'vencida') add(target.overdue, cents);
      if (op.display_status === 'por_vencer') add(target.due_soon, cents);
    }
  }
  const money = (t) => {
    const out = { ...t };
    for (const k of ['receivable', 'overdue', 'due_soon']) out[k] = { ...t[k], amount: fromCents(t[k].amount) };
    return out;
  };
  return { totals: money(totals), by_customer: [...byCustomer.values()].map(money) };
}
