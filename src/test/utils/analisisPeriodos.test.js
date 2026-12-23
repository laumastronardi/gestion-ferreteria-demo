// Análisis: qué parte de cada mes toma un período y contra qué fechas se compara.
import { describe, it, expect } from 'vitest';
import { describeRange, isInProgress, monthShares, orderRange, previousRange } from '../../components/stats/periods';

const HOY = '2026-12-22';
const rango = (startDate, endDate) => ({ startDate, endDate });
const DICIEMBRE = rango('2026-12-01', '2026-12-31');
const ULTIMOS_30 = rango('2026-11-23', '2026-12-22');

describe('qué parte de cada mes toma un período', () => {
  it('un mes entero cuenta una sola vez, aunque esté en curso', () => {
    expect(monthShares(DICIEMBRE, HOY)).toEqual([{ key: '2026-12', share: 1 }]);
  });

  it('"Últimos 30 días" toma una parte de cada mes, no dos meses enteros', () => {
    const partes = monthShares(ULTIMOS_30, HOY);
    expect(partes.map((p) => p.key)).toEqual(['2026-11', '2026-12']);
    expect(partes[0].share).toBeCloseTo(8 / 30);
    expect(partes[1].share).toBeCloseTo(22 / 31);
  });

  it('"Este año" no cuenta los meses que todavía no empezaron', () => {
    expect(monthShares(rango('2026-01-01', '2026-12-31'), '2026-03-10').map((p) => p.key))
      .toEqual(['2026-01', '2026-02', '2026-03']);
  });
});

describe('fechas elegidas al revés', () => {
  it('se dan vuelta, y una punta vacía queda vacía', () => {
    expect(orderRange(rango('2026-12-20', '2026-12-01'))).toEqual(rango('2026-12-01', '2026-12-20'));
    expect(orderRange(rango('2026-12-20', ''))).toEqual(rango('2026-12-20', ''));
  });

  it('un rango que termina antes de empezar no cuenta ningún costo', () => {
    expect(monthShares(rango('2026-12-20', '2026-12-01'), HOY)).toEqual([]);
  });
});

describe('contra qué fechas se compara', () => {
  it('diciembre cerrado se compara con noviembre, sin tocar octubre', () => {
    expect(previousRange(DICIEMBRE, '2027-01-05')).toEqual(rango('2026-11-01', '2026-11-30'));
  });

  it('febrero cerrado se compara con enero hasta el 31', () => {
    expect(previousRange(rango('2026-02-01', '2026-02-28'), HOY)).toEqual(rango('2026-01-01', '2026-01-31'));
  });

  it('el mes en curso se compara con los mismos días del mes anterior', () => {
    expect(previousRange(DICIEMBRE, HOY)).toEqual(rango('2026-11-01', '2026-11-22'));
  });

  it('el 31 se compara con el último día de un mes más corto', () => {
    expect(previousRange(rango('2026-03-01', '2026-03-31'), '2026-03-30')).toEqual(rango('2026-02-01', '2026-02-28'));
  });

  it('el año en curso se compara con los mismos meses y días del año pasado', () => {
    expect(previousRange(rango('2026-01-01', '2026-12-31'), HOY)).toEqual(rango('2025-01-01', '2025-12-22'));
  });

  it('un rango suelto se compara con la misma cantidad de días', () => {
    expect(previousRange(ULTIMOS_30, HOY)).toEqual(rango('2026-10-24', '2026-11-22'));
  });

  it('dice en palabras contra qué se compara', () => {
    expect(describeRange(rango('2026-10-01', '2026-10-31'), HOY)).toBe('octubre');
    expect(describeRange(rango('2025-12-01', '2025-12-31'), HOY)).toBe('diciembre de 2025');
    expect(describeRange(rango('2026-11-01', '2026-11-22'), HOY)).toBe('del 1 al 22 de noviembre');
    expect(describeRange(rango('2026-11-05', '2026-11-05'), HOY)).toBe('el 5 de noviembre');
    expect(describeRange(rango('2026-10-24', '2026-11-22'), HOY)).toBe('del 24/10/2026 al 22/11/2026');
  });

  it('un período que termina hoy ya no está en curso', () => {
    expect(isInProgress(DICIEMBRE, HOY)).toBe(true);
    expect(isInProgress(ULTIMOS_30, HOY)).toBe(false);
    expect(isInProgress(rango('2026-11-01', '2026-11-30'), HOY)).toBe(false);
  });

  it('un mes sigue en curso su último día', () => {
    expect(isInProgress(DICIEMBRE, '2026-12-31')).toBe(true);
    expect(isInProgress(DICIEMBRE, '2027-01-01')).toBe(false);
  });
});
