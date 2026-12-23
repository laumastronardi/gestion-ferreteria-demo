/**
 * Comprobantes fiscales. En la versión real los trae un proceso aparte desde
 * ARCA; acá se arman con las ventas y las facturas cargadas en la demo.
 */
import { coberturaSinHuecos } from '../../../server/services/arca/cobertura.js';
import { esNotaCredito } from '../../../server/services/arca/tiposComprobante.js';
import { seeded } from '../../../server/services/clover/demo.js';
import { addDays, getCurrentDateString } from '../../utils/dateTime';
import { inRange, insert, num, round2, sumBy } from '../helpers.js';
import { CUSTOMERS } from '../seed.js';

const [FACTURA_A, NOTA_CREDITO_A, FACTURA_B] = [1, 3, 6];
const CUIT = 80;
const CONSUMIDOR_FINAL = 99;
const RATES = ['iva_2_5', 'iva_5', 'iva_10_5', 'iva_21', 'iva_27'];
const FIRST_DAY = Date.parse('2024-01-01');

const caeOf = (key) => String(Math.floor(seeded(key)() * 1e13)).padStart(14, '7');

/** Ventas del día: una factura A a un cliente con CUIT algunos días, y el resto en un rango de facturas B. */
function issuedOn(date, total) {
  const random = seeded(`emitidos|${date}`);
  const day = Math.round((Date.parse(date) - FIRST_DAY) / 86400000);
  const customer = CUSTOMERS[Math.floor(random() * CUSTOMERS.length)];
  const toCustomer = random() < 0.4 ? round2(total * (0.03 + random() * 0.05)) : 0;
  const row = (tipo, amount, extra) => ({
    direccion: 'emitido', fecha_emision: date, tipo_comprobante: tipo, punto_venta: 3,
    iva_21: round2(amount - amount / 1.21), imp_total: round2(amount), cae: caeOf(`${date}|${tipo}`), ...extra,
  });
  const first = day * 60 + 1;
  return [
    row(FACTURA_B, total - toCustomer, {
      numero_desde: first, numero_hasta: first + 30 + Math.floor(random() * 25),
      tipo_doc_contraparte: CONSUMIDOR_FINAL, nro_doc_contraparte: '0', denominacion_contraparte: 'Consumidor final',
    }),
    ...(toCustomer ? [row(FACTURA_A, toCustomer, {
      numero_desde: day, numero_hasta: day, tipo_doc_contraparte: CUIT, nro_doc_contraparte: customer.cuit, denominacion_contraparte: customer.name,
    })] : []),
  ];
}

function received(db, from, to) {
  const suppliers = new Map(db.suppliers.map((s) => [s.id, s]));
  return db.invoices
    .filter((i) => inRange(i.invoice_date, from, to) && num(i.iva_amount) !== 0 && suppliers.get(i.supplier_id)?.cuit)
    .map((i) => {
      const supplier = suppliers.get(i.supplier_id);
      const number = Number(String(i.invoice_number).replace(/\D/g, '').slice(-8)) || 0;
      // Las notas de crédito vienen en positivo: el signo lo da el tipo.
      return {
        direccion: 'recibido', fecha_emision: i.invoice_date, tipo_comprobante: i.net_amount < 0 ? NOTA_CREDITO_A : FACTURA_A,
        punto_venta: 1, numero_desde: number, numero_hasta: number, cae: caeOf(`${supplier.cuit}|${number}`), tipo_doc_contraparte: CUIT,
        nro_doc_contraparte: supplier.cuit.replace(/\D/g, ''), denominacion_contraparte: supplier.name,
        [num(i.iva_percentage) === 10.5 ? 'iva_10_5' : 'iva_21']: Math.abs(num(i.iva_amount)),
        imp_total: round2(Math.abs(num(i.net_amount) + num(i.iva_amount))),
      };
    });
}

const naturalKey = (c) => [c.direccion, c.tipo_comprobante, c.punto_venta, c.numero_desde, c.nro_doc_contraparte].join('|');

/** Trae los comprobantes del rango. Repetirlo actualiza, no duplica. */
export function syncFiscal(db, from, to, extra = {}) {
  const daily = new Map();
  db.sales.filter((s) => inRange(s.date, from, to)).forEach((s) => daily.set(s.date, (daily.get(s.date) || 0) + num(s.amount)));
  const issued = [...daily].flatMap(([date, total]) => issuedOn(date, total));
  const incoming = received(db, from, to);

  const saved = new Map(db.fiscal.map((c) => [naturalKey(c), c]));
  [...issued, ...incoming].forEach((c) => {
    const existing = saved.get(naturalKey(c));
    if (existing) Object.assign(existing, c);
    else insert(db, 'fiscal', c);
  });
  insert(db, 'fiscalRuns', {
    range_start: from, range_end: to, status: 'ok', trigger_src: 'manual', emitidos_count: issued.length, recibidos_count: incoming.length,
    tramos_count: 1, total_amount: round2(sumBy([...issued, ...incoming], (c) => c.imp_total)), error: null, ...extra,
  });
}

function matching(db, q) {
  const types = (q.get('tipos') || '').split(',').filter(Boolean).map(Number);
  const number = Number(q.get('numero')) || 0;
  return db.fiscal.filter((c) => (!q.get('direccion') || c.direccion === q.get('direccion'))
    && inRange(c.fecha_emision, q.get('from'), q.get('to'))
    && (!q.get('cuit') || c.nro_doc_contraparte === q.get('cuit'))
    && (!number || (c.numero_desde <= number && c.numero_hasta >= number))
    && (!types.length || types.includes(c.tipo_comprobante)));
}

const SORT_FIELDS = {
  fecha: 'fecha_emision', tipo: 'tipo_comprobante', punto_venta: 'punto_venta', numero: 'numero_desde',
  doc: 'nro_doc_contraparte', importe: 'imp_total', cae: 'cae', direccion: 'direccion',
};

function totals(rows, direccion) {
  const side = rows.filter((c) => c.direccion === direccion);
  const signed = (field) => round2(sumBy(side, (c) => (esNotaCredito(c.tipo_comprobante) ? -1 : 1) * num(c[field])));
  return { cantidad: side.length, total: signed('imp_total'), impuestos: Object.fromEntries(RATES.map((r) => [r, signed(r)])) };
}

export const fiscalRoutes = [
  ['GET', /^\/arca\/comprobantes$/, ({ db, q }) => {
    const pageSize = Math.min(Number(q.get('pageSize')) || 50, 200);
    const page = Math.max(Number(q.get('page')) || 1, 1);
    const field = SORT_FIELDS[q.get('sortBy')] || 'fecha_emision';
    const sign = q.get('sortDir') === 'asc' ? 1 : -1;
    const rows = matching(db, q).sort((a, b) => sign * (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : a.id - b.id));
    return { rows: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
  }],
  ['GET', /^\/arca\/comprobantes\/totales$/, ({ db, q }) => {
    const rows = matching(db, q);
    return { emitido: totals(rows, 'emitido'), recibido: totals(rows, 'recibido') };
  }],
  ['GET', /^\/arca\/status$/, ({ db }) => {
    const runs = [...db.fiscalRuns].reverse();
    const ranges = runs.filter((r) => r.emitidos_count + r.recibidos_count > 0)
      .map((r) => ({ desde: r.range_start, hasta: r.range_end })).sort((a, b) => b.hasta.localeCompare(a.hasta));
    return { last_run: runs[0] || null, runs: runs.slice(0, 10), ...coberturaSinHuecos(ranges) };
  }],
  ['POST', /^\/arca\/dispatch$/, ({ db, body }) => {
    const today = getCurrentDateString();
    syncFiscal(db, body.from || addDays(today, -9), body.to && body.to < today ? body.to : today);
    return { dispatched: true };
  }],
];
