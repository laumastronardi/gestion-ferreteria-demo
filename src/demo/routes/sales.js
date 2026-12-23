/** Ventas diarias y sincronización con Clover (simulada). */
import { aggregateDailyTotals, dayRangeToMs, DEFAULT_TIMEZONE, toLocalDate } from '../../../server/services/clover/aggregate.js';
import { DEMO_MERCHANTS, demoGet } from '../../../server/services/clover/demo.js';
import { resolveTender } from '../../../server/services/clover/tenderMap.js';
import { addDays, getCurrentDateString } from '../../utils/dateTime';
import { byId, fail, inRange, insert, newestFirst, now, num, remove } from '../helpers.js';

const saleOf = (body) => {
  const amount = parseFloat(body.amount);
  if (Number.isNaN(amount) || amount < 0) fail(400, 'Monto inválido');
  return { date: body.date, amount, payment_method: body.payment_method || 'efectivo', card_type: body.card_type || null };
};
const addSale = (db, body) => insert(db, 'sales', { ...saleOf(body), source: 'manual', external_ref: null });

/** Totales por día y medio de pago de la terminal simulada: el agrupado es el mismo de la integración real. */
export function cloverTotals(startDate, endDate) {
  const { startMs, endMs } = dayRangeToMs(startDate, endDate);
  const filter = [`createdTime>=${startMs}`, `createdTime<=${endMs}`];
  return aggregateDailyTotals(DEMO_MERCHANTS.flatMap((m) =>
    demoGet(m, '/payments', { filter, limit: Infinity }).elements.map((p) => ({ ...p, posnet: m.numero }))));
}

/** Deja las ventas de Clover del rango iguales a `buckets`. Lo cargado a mano no se toca. */
export function saveCloverTotals(db, buckets, startDate, endDate) {
  const refs = new Set(buckets.map((b) => b.external_ref));
  const saved = new Map(db.sales.filter((s) => s.external_ref).map((s) => [s.external_ref, s]));
  db.sales = db.sales.filter((s) => s.source !== 'clover' || !inRange(s.date, startDate, endDate) || refs.has(s.external_ref));
  buckets.forEach((b) => {
    const row = saved.get(b.external_ref);
    if (row) Object.assign(row, { amount: b.amount });
    else {
      insert(db, 'sales', {
        date: b.date, amount: b.amount, payment_method: b.payment_method, card_type: b.card_type,
        source: 'clover', external_ref: b.external_ref,
      });
    }
  });
}

function manualOverlap(db, startDate, endDate) {
  const groups = new Map();
  db.sales // el efectivo nunca pasa por la terminal
    .filter((s) => s.source === 'manual' && s.payment_method !== 'efectivo' && inRange(s.date, startDate, endDate))
    .forEach((s) => {
      const key = `${s.date}|${s.payment_method}|${s.card_type}`;
      const g = groups.get(key) || { date: s.date, payment_method: s.payment_method, card_type: s.card_type, rows_count: 0, amount: 0 };
      groups.set(key, { ...g, rows_count: g.rows_count + 1, amount: g.amount + num(s.amount) });
    });
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function syncClover({ db, q }) {
  const days = Math.min(Math.max(parseInt(q.get('days'), 10) || 2, 1), 90);
  const today = getCurrentDateString();
  const startDate = q.get('startDate') || q.get('endDate') || addDays(today, 1 - days);
  const endDate = q.get('endDate') || q.get('startDate') || today;
  if (startDate > endDate) fail(400, 'startDate no puede ser posterior a endDate');

  const { buckets, stats, unmapped } = cloverTotals(startDate, endDate);
  const dryRun = ['1', 'true'].includes(q.get('dryRun'));
  const run = {
    range_start: startDate, range_end: endDate, status: dryRun ? 'dry_run' : 'ok', trigger_src: 'manual',
    payments_count: stats.received, buckets_count: buckets.length, total_amount: stats.total_amount, unmapped,
  };
  const overlap = manualOverlap(db, startDate, endDate);
  if (!dryRun) {
    saveCloverTotals(db, buckets, startDate, endDate);
    insert(db, 'cloverRuns', { ...run, error: null });
  }
  return { ...run, stats, manual_overlap: overlap, buckets, duration_ms: 0 };
}

const filtered = (db, q) => db.sales.filter((s) =>
  inRange(s.date, q.get('startDate'), q.get('endDate')) && (!q.get('paymentMethod') || s.payment_method === q.get('paymentMethod')));

export const salesRoutes = [
  ['GET', /^\/daily-sales$/, ({ db, q }) => ({ data: filtered(db, q).sort(newestFirst('date')), error: null })],
  ['GET', /^\/daily-sales\/stats$/, ({ db, q }) => {
    const days = new Map();
    filtered(db, q).sort(newestFirst('date')).forEach((s) => {
      const day = days.get(s.date) || { date: s.date, total: 0, count: 0 };
      days.set(s.date, { ...day, total: day.total + num(s.amount), count: day.count + 1 });
    });
    return { data: [...days.values()], error: null };
  }],
  ['GET', /^\/daily-sales\/check-duplicate$/, ({ db, q }) => {
    const row = db.sales.find((s) => s.date === q.get('date') && num(s.amount) === num(q.get('amount')) && s.payment_method === q.get('payment_method'));
    return { exists: Boolean(row), existingSale: row || null };
  }],
  ['POST', /^\/daily-sales$/, ({ db, body }) => ({ data: addSale(db, body), error: null })],
  ['POST', /^\/daily-sales\/bulk$/, ({ db, body }) => {
    const rows = (Array.isArray(body) ? body : []).map(saleOf).map((sale) => addSale(db, sale));
    return { data: rows, error: null, success: true, count: rows.length };
  }],
  ['PUT', /^\/daily-sales\/(\d+)$/, ({ db, params: [id], body }) =>
    ({ data: Object.assign(byId(db.sales, id) || fail(404, 'No encontrado'), saleOf(body), { updated_at: now() }), error: null })],
  ['DELETE', /^\/daily-sales\/(\d+)$/, ({ db, params: [id] }) => {
    remove(db, 'sales', id);
    return { error: null };
  }],

  ['POST', /^\/clover\/sync$/, syncClover],
  ['GET', /^\/clover\/status$/, ({ db }) => ({
    posnets: DEMO_MERCHANTS.map((m) => ({ posnet: m.numero, label: `Posnet ${m.numero}`, merchant_id: m.merchantId })),
    base_url: 'simulado', timezone: DEFAULT_TIMEZONE, today: toLocalDate(Date.now()), sync_start_date: null,
    runs: db.cloverRuns.slice(-10).reverse(),
  })],
  ['GET', /^\/clover\/tenders$/, () => ({
    tenders: DEMO_MERCHANTS.flatMap((m) => demoGet(m, '/tenders').elements.map((t) => {
      const { method, known } = resolveTender(t);
      return { posnet: m.numero, id: t.id, label: t.label, label_key: t.labelKey, enabled: t.enabled, payment_method: method, known, ignored: method === null };
    })),
    unknown_enabled: [],
  })],
];
