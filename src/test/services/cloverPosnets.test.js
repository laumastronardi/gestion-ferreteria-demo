// Importación de Clover con más de un posnet: cada posnet es un comercio aparte en
// Clover, con su propia clave, y sus ventas se suman en un solo total por día y medio.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const db = vi.hoisted(() => {
  const conn = {
    beginTransaction: vi.fn(),
    query: vi.fn(async () => [{}]),
    commit: vi.fn(),
    rollback: vi.fn(),
    release: vi.fn(),
  };
  return { conn, pool: { query: vi.fn(async () => [[]]), getConnection: vi.fn(async () => conn) } };
});
vi.mock('../../../server/db/connection.js', () => ({ pool: db.pool }));

import { parseMerchants, getPaymentsAllPosnets } from '../../../server/services/clover/client.js';
import { syncRange } from '../../../server/services/clover/sync.js';

const DIA = '2026-12-05';
const MEDIODIA = Date.parse(`${DIA}T15:00:00Z`);   // 12:00 en Argentina

// El posnet nuevo tiene otros ids de tender: se reconocen por labelKey.
const TENDERS = {
  1: { debito: { id: 'DEMOTENDER001', labelKey: 'com.clover.tender.debit_card' } },
  2: {
    debito: { id: 'NUEVODEBITO01', labelKey: 'com.clover.tender.debit_card' },
    qr: { id: 'NUEVOQR000001', labelKey: 'ar.com.fiserv.fiservqr.prod' },
  },
};

/** @param amount en centavos, como los devuelve Clover */
const pago = (id, tender, cardType, amount) => ({
  id, amount, result: 'SUCCESS', createdTime: MEDIODIA, tender, cardTransaction: { cardType },
});

const PAGOS = {
  M1: [pago('a', TENDERS[1].debito, 'VISA', 100000)],
  M2: [pago('b', TENDERS[2].debito, 'VISA', 50000), pago('c', TENDERS[2].qr, 'OTHER', 20000)],
};

/** Simula la API de Clover: cada comercio acepta sólo su propia clave. */
function simularClover({ rechazar = [] } = {}) {
  const claves = { M1: 'clave-1', M2: 'clave-2' };
  const fetchMock = vi.fn(async (url, opts) => {
    const merchantId = new URL(url).pathname.split('/')[3];
    const auth = opts.headers.Authorization;
    if (rechazar.includes(merchantId) || auth !== `Bearer ${claves[merchantId]}`) {
      return new Response('401 Unauthorized', { status: 401 });
    }
    return new Response(JSON.stringify({ elements: PAGOS[merchantId] }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// Las variables de los posnets 3 en adelante se vacían para que el entorno de quien
// corre los tests no cambie el resultado.
function configurarDosPosnets() {
  for (let n = 3; n <= 9; n++) {
    vi.stubEnv(`CLOVER_MERCHANT_ID_${n}`, '');
    vi.stubEnv(`CLOVER_API_TOKEN_${n}`, '');
  }
  vi.stubEnv('CLOVER_MERCHANT_ID', 'M1');
  vi.stubEnv('CLOVER_API_TOKEN', 'clave-1');
  vi.stubEnv('CLOVER_MERCHANT_ID_2', 'M2');
  vi.stubEnv('CLOVER_API_TOKEN_2', 'clave-2');
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('parseMerchants', () => {
  const PRIMERO = { CLOVER_MERCHANT_ID: 'M1', CLOVER_API_TOKEN: 'clave-1' };

  it('con un solo posnet configurado funciona como siempre', () => {
    expect(parseMerchants(PRIMERO)).toEqual([
      { numero: 1, merchantId: 'M1', token: 'clave-1', tokenVar: 'CLOVER_API_TOKEN' },
    ]);
  });

  it('suma el segundo posnet con su propia clave', () => {
    const merchants = parseMerchants({ ...PRIMERO, CLOVER_MERCHANT_ID_2: 'M2', CLOVER_API_TOKEN_2: 'clave-2' });
    expect(merchants).toHaveLength(2);
    expect(merchants[1]).toEqual({ numero: 2, merchantId: 'M2', token: 'clave-2', tokenVar: 'CLOVER_API_TOKEN_2' });
  });

  it('un posnet configurado a medias es un error, no se saltea', () => {
    expect(() => parseMerchants({ ...PRIMERO, CLOVER_MERCHANT_ID_2: 'M2' })).toThrow(/CLOVER_API_TOKEN_2/);
    expect(() => parseMerchants({ ...PRIMERO, CLOVER_API_TOKEN_2: 'clave-2' })).toThrow(/CLOVER_MERCHANT_ID_2/);
  });

  it('el mismo comercio cargado en dos posnets es un error, para no sumar la plata dos veces', () => {
    expect(() => parseMerchants({ ...PRIMERO, CLOVER_MERCHANT_ID_2: 'M1', CLOVER_API_TOKEN_2: 'clave-1' }))
      .toThrow(/repite el comercio del posnet 1/);
  });

  it('un posnet fuera de rango es un error, no se ignora', () => {
    expect(() => parseMerchants({ ...PRIMERO, CLOVER_MERCHANT_ID_10: 'M10', CLOVER_API_TOKEN_10: 'clave-10' }))
      .toThrow(/CLOVER_(MERCHANT_ID|API_TOKEN)_10 no se usa/);
  });

  it('sin el primer posnet no arranca', () => {
    expect(() => parseMerchants({ CLOVER_MERCHANT_ID_2: 'M2', CLOVER_API_TOKEN_2: 'clave-2' }))
      .toThrow(/CLOVER_MERCHANT_ID y CLOVER_API_TOKEN/);
  });
});

describe('getPaymentsAllPosnets', () => {
  it('consulta cada posnet con su propia clave y marca de qué posnet es cada pago', async () => {
    configurarDosPosnets();
    const fetchMock = simularClover();

    const pagos = await getPaymentsAllPosnets({ startMs: MEDIODIA - 1000, endMs: MEDIODIA + 1000 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(pagos.map(p => [p.id, p.posnet])).toEqual([['a', 1], ['b', 2], ['c', 2]]);
  });

  it('si un posnet rechaza la clave, falla todo y el error dice cuál y qué variable revisar', async () => {
    configurarDosPosnets();
    simularClover({ rechazar: ['M2'] });

    const error = await getPaymentsAllPosnets({ startMs: MEDIODIA - 1000, endMs: MEDIODIA + 1000 })
      .catch(err => err);
    expect(error.message).toMatch(/Posnet 2 \(M2\).*401/s);
    expect(error.message).toMatch(/CLOVER_API_TOKEN_2/);
    expect(error.message).not.toContain('clave-');   // nunca el valor de la clave
  });
});

describe('syncRange con dos posnets', () => {
  it('suma los dos posnets en una sola fila por día y medio, con la misma identidad que antes', async () => {
    configurarDosPosnets();
    simularClover();

    const result = await syncRange({ startDate: DIA, endDate: DIA });

    expect(result.payments_count).toBe(3);
    expect(result.total_amount).toBe(1700);

    const inserts = db.conn.query.mock.calls.filter(([sql]) => /INSERT INTO daily_sales/.test(sql));
    const filas = inserts.map(([, params]) => params);
    expect(filas).toHaveLength(2);
    // [date, amount, payment_method, card_type, external_ref]
    expect(filas).toContainEqual([DIA, 1500, 'debito', 'visa', `clover:${DIA}:debito:visa`]);
    expect(filas).toContainEqual([DIA, 200, 'qr_digital', 'billetera', `clover:${DIA}:qr_digital:billetera`]);
    expect(db.conn.commit).toHaveBeenCalled();
  });

  it('si falla un posnet no guarda nada y deja registrado el error', async () => {
    configurarDosPosnets();
    simularClover({ rechazar: ['M2'] });

    await expect(syncRange({ startDate: DIA, endDate: DIA })).rejects.toThrow(/Posnet 2/);

    expect(db.pool.getConnection).not.toHaveBeenCalled();
    const log = db.pool.query.mock.calls.find(([sql]) => /INSERT INTO clover_sync_runs/.test(sql));
    expect(log[1][2]).toBe('error');
    expect(log[1][8]).toMatch(/Posnet 2/);
  });
});
