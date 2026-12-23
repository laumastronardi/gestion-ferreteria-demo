/**
 * Clover simulado para la demo (CLOVER_DEMO=1).
 *
 * Responde con el mismo formato que la API real, así que todo lo que viene
 * después (paginado, mapeo de medios de pago, totales por día, upsert) es el
 * código de producción. Los pagos salen de una semilla por día: pedir dos veces
 * la misma fecha devuelve lo mismo, y por eso sincronizar de nuevo no duplica.
 */
import { DEFAULT_TIMEZONE, toLocalDate, zonedTimeToUtcMs } from './aggregate.js';

export const isDemo = (env = process.env) => env.CLOVER_DEMO === '1';

export const DEMO_MERCHANTS = [
  { numero: 1, merchantId: 'DEMO-COMERCIO-1', token: 'demo', tokenVar: 'CLOVER_API_TOKEN' },
  { numero: 2, merchantId: 'DEMO-COMERCIO-2', token: 'demo', tokenVar: 'CLOVER_API_TOKEN_2' },
];

const TENDERS = [
  { id: 'demo-debito', label: 'Tarjeta de débito', labelKey: 'com.clover.tender.debit_card', enabled: true },
  { id: 'demo-credito', label: 'Tarjeta de crédito', labelKey: 'com.clover.tender.credit_card', enabled: true },
  { id: 'demo-qr', label: 'QR', labelKey: 'ar.com.fiserv.fiservqr.prod', enabled: true },
  { id: 'demo-prepaga', label: 'Prepaga', labelKey: 'com.clover.tender.argentina.prepaid', enabled: true },
];

/** Cuánto se vende en cada mes respecto del promedio, de enero a diciembre. */
const SEASON = [0.88, 0.86, 0.97, 1, 0.98, 0.94, 1.02, 1.04, 1.06, 1.08, 1.12, 1.16];

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function seeded(text) {
  let a = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');

function paymentsOfDay(date, merchant) {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (weekday === 0) return []; // domingo cerrado
  const random = seeded(`${date}|${merchant.merchantId}`);
  const season = SEASON[Number(date.slice(5, 7)) - 1];
  const count = (weekday === 6 ? 8 : 14) + Math.floor(random() * 10);

  return Array.from({ length: count }, (_, i) => {
    const r = random();
    const tender = TENDERS[r < 0.4 ? 0 : r < 0.7 ? 1 : r < 0.94 ? 2 : 3];
    const wallet = tender.id === 'demo-qr' && random() < 0.7;
    const amount = Math.round((3000 + random() ** 3 * 140000) * season) * 100; // centavos
    const refunded = random() < 0.03;
    return {
      id: `demo-${merchant.numero}-${date}-${i}`,
      createdTime: zonedTimeToUtcMs(date, `${pad(8 + Math.floor(random() * 10))}:${pad(Math.floor(random() * 60))}:00.000`),
      amount,
      result: random() < 0.04 ? 'FAIL' : 'SUCCESS',
      tender,
      cardTransaction: { cardType: wallet ? 'OTHER' : random() < 0.6 ? 'VISA' : 'MC' },
      refunds: { elements: refunded ? [{ amount: Math.round(amount / 200) * 100 }] : [] },
    };
  });
}

/** Reemplaza al GET real: mismas rutas, mismos filtros y mismo paginado. */
export function demoGet(merchant, pathname, params = {}) {
  if (pathname === '') return { id: merchant.merchantId, name: 'Ferretería Demo' };
  if (pathname === '/tenders') return { elements: TENDERS };

  const limitOf = (op) => Number((params.filter || []).find((f) => f.startsWith(`createdTime${op}`))?.split('=')[1]);
  const from = limitOf('>=');
  const to = Math.min(limitOf('<='), Date.now());
  const all = [];
  for (let ms = from; ms <= to; ms += 24 * 60 * 60 * 1000) {
    all.push(...paymentsOfDay(toLocalDate(ms, DEFAULT_TIMEZONE), merchant));
  }
  const inRange = all.filter((p) => p.createdTime >= from && p.createdTime <= to);
  return { elements: inRange.slice(params.offset || 0, (params.offset || 0) + (params.limit || 1000)) };
}
