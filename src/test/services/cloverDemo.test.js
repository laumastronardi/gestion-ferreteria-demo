import { describe, it, expect } from 'vitest';
import { demoGet, DEMO_MERCHANTS } from '../../../server/services/clover/demo.js';
import { aggregateDailyTotals, dayRangeToMs } from '../../../server/services/clover/aggregate.js';

const pedir = (date, extra = {}) => {
  const { startMs, endMs } = dayRangeToMs(date, date);
  return demoGet(DEMO_MERCHANTS[0], '/payments', {
    filter: [`createdTime>=${startMs}`, `createdTime<=${endMs}`], limit: 1000, offset: 0, ...extra,
  }).elements;
};

describe('Clover simulado', () => {
  it('la misma fecha devuelve siempre los mismos pagos', () => {
    expect(pedir('2026-03-10')).toEqual(pedir('2026-03-10'));
  });

  it('todos los medios de pago se reconocen y caen en el día pedido', () => {
    const { buckets, unmapped } = aggregateDailyTotals(pedir('2026-03-10'));
    expect(buckets.length).toBeGreaterThan(0);
    expect(unmapped).toEqual([]);
    expect(new Set(buckets.map((b) => b.date))).toEqual(new Set(['2026-03-10']));
  });

  it('respeta el paginado y no hay ventas los domingos', () => {
    const todos = pedir('2026-03-10');
    expect(pedir('2026-03-10', { limit: 5, offset: 5 })).toEqual(todos.slice(5, 10));
    expect(pedir('2026-03-08')).toEqual([]);
  });
});
