import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { dayRangeToMs, toLocalDate } from '../../../server/services/clover/aggregate.js';

const TZ = 'America/Argentina/Buenos_Aires';
const FLOOR = '2026-08-01';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Réplica de la resolución de rango de server/routes/cloverSync.js.
 *
 * Se testea acá porque es la guarda que impide duplicar ventas: los días
 * anteriores al corte ya tienen la tarjeta cargada a mano, y las filas 'manual' y
 * 'clover' conviven sin pisarse, así que sincronizarlos sumaría la plata dos veces.
 */
function resolveRange({ isCron, startDate, endDate, days = 2, today }) {
  if (!isCron && (startDate || endDate)) {
    const from = startDate || endDate;
    const to = endDate || startDate;
    if (!DATE_RE.test(from) || !DATE_RE.test(to)) return { error: 'formato' };
    if (from > to) return { error: 'invertido' };
    if (from < FLOOR) return { error: 'antes del piso' };
    return { startDate: from, endDate: to };
  }
  if (isCron && (startDate || endDate)) return { error: 'cron con rango' };

  const start = new Date(`${today}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const range = { startDate: start.toISOString().slice(0, 10), endDate: today };

  if (range.endDate < FLOOR) return { skip: true };
  if (range.startDate < FLOOR) range.startDate = FLOOR;
  return range;
}

describe('piso de sincronización (CLOVER_SYNC_START_DATE)', () => {
  it('rechaza el rango manual que arranca antes del corte', () => {
    // el caso que importa: ese día ya tiene la tarjeta cargada a mano
    expect(resolveRange({ isCron: false, startDate: '2026-07-31', endDate: '2026-07-31' }))
      .toHaveProperty('error');
    expect(resolveRange({ isCron: false, startDate: '2026-07-20', endDate: '2026-08-05' }))
      .toHaveProperty('error');
  });

  it('acepta el rango manual desde el corte en adelante', () => {
    expect(resolveRange({ isCron: false, startDate: FLOOR, endDate: '2026-08-05' }))
      .toEqual({ startDate: '2026-08-01', endDate: '2026-08-05' });
  });

  it('el cron recorta al piso en vez de fallar', () => {
    // corriendo el 02/08 con days=3 pediría desde el 31/07
    expect(resolveRange({ isCron: true, days: 3, today: '2026-08-02' }))
      .toEqual({ startDate: '2026-08-01', endDate: '2026-08-02' });
  });

  it('el cron no hace nada si todo el rango es anterior al corte', () => {
    expect(resolveRange({ isCron: true, days: 2, today: '2026-07-31' }))
      .toEqual({ skip: true });
  });

  it('el cron nunca puede pedir un rango explícito', () => {
    expect(resolveRange({ isCron: true, startDate: '2026-01-01', endDate: '2026-01-31' }))
      .toHaveProperty('error');
  });

  it('rechaza fechas invertidas y formatos inválidos', () => {
    expect(resolveRange({ isCron: false, startDate: '2026-08-10', endDate: '2026-08-05' }))
      .toHaveProperty('error');
    expect(resolveRange({ isCron: false, startDate: '10/08/2026', endDate: '2026-08-05' }))
      .toHaveProperty('error');
  });

  it('el rango de un día cubre la jornada argentina completa', () => {
    const { startMs, endMs } = dayRangeToMs(FLOOR, FLOOR, TZ);
    expect(toLocalDate(startMs, TZ)).toBe(FLOOR);
    expect(toLocalDate(endMs, TZ)).toBe(FLOOR);
    expect(toLocalDate(startMs - 1, TZ)).toBe('2026-07-31');
  });
});
