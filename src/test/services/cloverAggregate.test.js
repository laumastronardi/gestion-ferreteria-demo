import { describe, it, expect } from 'vitest';
import {
  aggregateDailyTotals,
  toLocalDate,
  dayRangeToMs,
  netAmountCents,
  isCountable,
  buildExternalRef,
} from '../../../server/services/clover/aggregate.js';

const TZ = 'America/Argentina/Buenos_Aires';

const TENDER = {
  debito:  { id: 'DEMOTENDER001', label: 'Tarjeta de débito',  labelKey: 'com.clover.tender.debit_card' },
  credito: { id: 'DEMOTENDER002', label: 'Tarjeta de crédito', labelKey: 'com.clover.tender.credit_card' },
  qr:      { id: 'DEMOTENDER003', label: 'QR PosNet',          labelKey: 'ar.com.fiserv.fiservqr.prod' },
};

/** @param amount en centavos, como los devuelve Clover */
const pay = (iso, tender, cardType, amount, extra = {}) => ({
  id: `P${iso}${amount}`,
  amount,
  result: 'SUCCESS',
  createdTime: Date.parse(iso),
  tender,
  cardTransaction: cardType ? { cardType } : undefined,
  ...extra,
});

describe('toLocalDate', () => {
  it('imputa al día correcto en Argentina, no en UTC', () => {
    // 02:00 UTC del 31 son las 23:00 del 30 en Argentina (UTC-3)
    expect(toLocalDate(Date.parse('2026-07-31T02:00:00Z'), TZ)).toBe('2026-07-30');
    // 03:00 UTC es exactamente medianoche del 31
    expect(toLocalDate(Date.parse('2026-07-31T03:00:00Z'), TZ)).toBe('2026-07-31');
    expect(toLocalDate(Date.parse('2026-07-31T20:00:00Z'), TZ)).toBe('2026-07-31');
  });
});

describe('dayRangeToMs', () => {
  it('cubre el día local completo, de medianoche a medianoche', () => {
    const { startMs, endMs } = dayRangeToMs('2026-07-31', '2026-07-31', TZ);
    expect(toLocalDate(startMs, TZ)).toBe('2026-07-31');
    expect(toLocalDate(endMs, TZ)).toBe('2026-07-31');
    // un instante antes del inicio ya es el día anterior
    expect(toLocalDate(startMs - 1, TZ)).toBe('2026-07-30');
    expect(toLocalDate(endMs + 1, TZ)).toBe('2026-08-01');
    expect(endMs - startMs).toBe(24 * 60 * 60 * 1000 - 1);
  });
});

describe('netAmountCents / isCountable', () => {
  it('resta las devoluciones, vengan expandidas o como array', () => {
    expect(netAmountCents(pay('2026-07-15T18:00:00Z', TENDER.debito, 'VISA', 100000))).toBe(100000);
    expect(netAmountCents({ amount: 100000, refunds: { elements: [{ amount: 30000 }] } })).toBe(70000);
    expect(netAmountCents({ amount: 100000, refunds: [{ amount: 30000 }, { amount: 20000 }] })).toBe(50000);
  });

  it('descarta lo que no se cobró de verdad', () => {
    expect(isCountable({ result: 'SUCCESS' })).toBe(true);
    expect(isCountable({ result: 'FAIL' })).toBe(false);
    expect(isCountable({ result: 'SUCCESS', voided: true })).toBe(false);
  });
});

describe('aggregateDailyTotals', () => {
  it('agrupa por fecha, método y tarjeta', () => {
    const { buckets, stats } = aggregateDailyTotals([
      pay('2026-07-15T18:00:00Z', TENDER.debito, 'VISA', 150000),
      pay('2026-07-15T19:00:00Z', TENDER.debito, 'VISA', 250000),
      pay('2026-07-15T19:30:00Z', TENDER.debito, 'MC', 100000),
      pay('2026-07-16T14:00:00Z', TENDER.debito, 'VISA', 500000),
    ], { timezone: TZ });

    expect(buckets).toHaveLength(3);
    expect(buckets).toContainEqual(expect.objectContaining({
      date: '2026-07-15', payment_method: 'debito', card_type: 'visa', amount: 4000, payments: 2,
    }));
    expect(buckets).toContainEqual(expect.objectContaining({
      date: '2026-07-15', payment_method: 'debito', card_type: 'mastercard', amount: 1000,
    }));
    expect(stats.counted).toBe(4);
  });

  it('descarta fallidos y anulados, y resta devoluciones', () => {
    const { buckets, stats } = aggregateDailyTotals([
      pay('2026-07-15T18:00:00Z', TENDER.credito, 'VISA', 100000),
      pay('2026-07-15T18:05:00Z', TENDER.credito, 'VISA', 999999, { result: 'FAIL' }),
      pay('2026-07-15T18:10:00Z', TENDER.credito, 'VISA', 888888, { voided: true }),
      pay('2026-07-15T18:20:00Z', TENDER.credito, 'VISA', 50000, { refunds: { elements: [{ amount: 20000 }] } }),
    ], { timezone: TZ });

    // 100000 + (50000 - 20000) = 130000 centavos
    expect(buckets).toHaveLength(1);
    expect(buckets[0].amount).toBe(1300);
    expect(stats.skipped).toBe(2);
    expect(stats.refunded).toBe(1);
  });

  it('imputa la venta nocturna al día argentino, no al UTC', () => {
    // esta es la falla más cara posible: correr el total al día siguiente
    const { buckets } = aggregateDailyTotals([
      pay('2026-08-01T01:30:00Z', TENDER.qr, 'OTHER', 100000),   // 30/07 22:30 ART
      pay('2026-08-01T04:00:00Z', TENDER.qr, 'OTHER', 200000),   // 01/08 01:00 ART
    ], { timezone: TZ });

    expect(buckets.map(b => b.date)).toEqual(['2026-07-31', '2026-08-01']);
  });

  it('ignora el efectivo y no lo cuenta como venta', () => {
    const efectivo = { id: 'DEMOTENDER005', label: 'Efectivo', labelKey: 'com.clover.tender.cash' };
    const { buckets, stats } = aggregateDailyTotals([
      pay('2026-07-15T18:00:00Z', efectivo, undefined, 500000),
      pay('2026-07-15T18:00:00Z', TENDER.debito, 'VISA', 100000),
    ], { timezone: TZ });

    expect(buckets).toHaveLength(1);
    expect(buckets[0].payment_method).toBe('debito');
    expect(stats.ignored).toBe(1);
  });

  it('reporta los tenders desconocidos en vez de tragárselos', () => {
    const nuevo = { id: 'NUEVO123', label: 'MODO', labelKey: 'ar.com.modo.qr' };
    const { buckets, unmapped } = aggregateDailyTotals([
      pay('2026-07-15T18:00:00Z', nuevo, 'OTHER', 100000),
      pay('2026-07-15T19:00:00Z', nuevo, 'OTHER', 100000),
    ], { timezone: TZ });

    expect(buckets[0]).toMatchObject({ payment_method: 'otros', amount: 2000 });
    expect(unmapped).toHaveLength(1);
    expect(unmapped[0]).toMatchObject({ tender_id: 'NUEVO123', tender_label: 'MODO', count: 2 });
  });

  it('suma en centavos para no arrastrar error de punto flotante', () => {
    // 0.10 + 0.20 !== 0.30 en flotante; sumando enteros sí da exacto
    const { buckets } = aggregateDailyTotals([
      pay('2026-07-15T18:00:00Z', TENDER.debito, 'VISA', 10),
      pay('2026-07-15T18:01:00Z', TENDER.debito, 'VISA', 20),
    ], { timezone: TZ });
    expect(buckets[0].amount).toBe(0.3);
  });

  it('descarta los totales que quedan en cero', () => {
    // una venta enteramente devuelta no deja fila
    const { buckets } = aggregateDailyTotals([
      pay('2026-07-15T18:00:00Z', TENDER.debito, 'VISA', 100000, { refunds: [{ amount: 100000 }] }),
    ], { timezone: TZ });
    expect(buckets).toHaveLength(0);
  });

  it('arma el external_ref que da la idempotencia', () => {
    const { buckets } = aggregateDailyTotals([
      pay('2026-07-15T18:00:00Z', TENDER.debito, 'VISA', 100000),
    ], { timezone: TZ });

    expect(buckets[0].external_ref).toBe('clover:2026-07-15:debito:visa');
    expect(buildExternalRef('2026-07-15', 'prepaga', null)).toBe('clover:2026-07-15:prepaga:-');
  });
});
