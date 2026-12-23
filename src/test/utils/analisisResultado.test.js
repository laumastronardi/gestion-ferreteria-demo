// Análisis: el resultado del período y sus avisos. Las reglas están en docs/funcionalidades/analisis-simplificado.md.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { analyzePeriod, computeMonthlyHistory, prepareData, resolveRange } from '../../components/stats/profit';
import { computeExpenseRanking, computePending, computeSeasonalProjection } from '../../components/stats/metrics';
import { getLaborCostByMonth } from '../../services/receiptsApi';
import { api } from '../../api/client';
import { dentroDeDias, haceDias } from '../fechas';

const HOY = '2026-12-22';
const mes = (key, ultimo = '30') => ({ startDate: `${key}-01`, endDate: `${key}-${ultimo}` });
const NOVIEMBRE = mes('2026-11');
const DICIEMBRE = mes('2026-12', '31');

const venta = (date, amount) => ({ date, amount: String(amount), payment_method: 'efectivo' });
const factura = (invoice_date, neto) => ({ invoice_date, net_amount: String(neto) });
const gasto = (periodo, description, amount) => ({
  type: 'expense', category: 'rent', description, amount: String(amount), subcategory: periodo, date: `${periodo}-10`,
});

// Octubre y noviembre completos. En diciembre todavía no hay sueldos ni alquiler.
const datos = (cambios = {}) => prepareData({
  sales: [
    venta('2026-10-01', 14000), venta('2026-11-02', 14000), venta('2026-11-25', 14000), venta('2026-12-01', 21000),
  ],
  invoices: [factura('2026-11-10', 5000)],
  laborByMonth: { '2026-10': { total: 900, count: 2 }, '2026-11': { total: 1000, count: 2 } },
  fixedExpenses: [gasto('2026-10', 'Alquiler', 600), gasto('2026-11', 'Alquiler', 600), gasto('2026-11', 'Arreglo de la persiana', 400)],
  templates: [{ label: 'Alquiler' }],
  ...cambios,
});

describe('resultado de un mes cerrado', () => {
  const nov = analyzePeriod(datos(), NOVIEMBRE, HOY);

  it('resta el costo de lo vendido (ventas ÷ 1,40), los sueldos y los gastos fijos', () => {
    expect(nov.costoVentas).toBeCloseTo(20000);
    expect(nov.resultado).toBeCloseTo(28000 - 20000 - 1000 - 1000);
    expect(nov.margenPct).toBeCloseTo((6000 / 28000) * 100);
  });

  it('muestra aparte cuánto daría restando las compras', () => {
    expect(nov.resultadoConCompras).toBeCloseTo(28000 - 5000 - 1000 - 1000);
  });

  it('vender lo necesario para cubrir los costos da resultado cero', () => {
    expect(nov.ventasNecesarias - nov.ventasNecesarias / 1.4).toBeCloseTo(nov.costoLaboral + nov.gastosFijos);
  });

  it('se compara con octubre solo, y también el resultado', () => {
    expect(nov.previous.ventas).toBe(14000);
    expect(nov.previous.resultado).toBeCloseTo(14000 - 10000 - 900 - 600);
    expect(nov.notes).toEqual([]);
  });

  it('un gasto cuenta en el mes al que corresponde, no en el que se pagó', () => {
    const pagadoDespues = { ...gasto('2026-11', 'Alquiler', 600), date: '2026-12-03' };
    expect(analyzePeriod(datos({ fixedExpenses: [pagadoDespues] }), NOVIEMBRE, HOY).gastosFijos).toBe(600);
  });
});

describe('comparar contra un mes sin gastos fijos cargados', () => {
  it('compara las ventas, pero no el resultado', () => {
    const nov = analyzePeriod(datos({ fixedExpenses: [gasto('2026-11', 'Alquiler', 600)] }), NOVIEMBRE, HOY);
    expect(nov.previous.ventas).toBe(14000);
    expect(nov.previous.resultado).toBeNull();
  });
});

describe('lo que falta cargar en el mes en curso', () => {
  const dic = analyzePeriod(datos(), DICIEMBRE, HOY);

  it('sin recibos, usa los sueldos del último mes cargado y avisa', () => {
    expect(dic.costoLaboral).toBe(1000);
    expect(dic.notes[0]).toMatch(/sueldos de diciembre están estimados con los de noviembre/);
  });

  it('al cargar los recibos, la estimación se reemplaza', () => {
    const laborByMonth = { '2026-11': { total: 1000, count: 2 }, '2026-12': { total: 1300, count: 2 } };
    const conRecibos = analyzePeriod(datos({ laborByMonth }), DICIEMBRE, HOY);
    expect(conRecibos.costoLaboral).toBe(1300);
    expect(conRecibos.notes.join()).not.toMatch(/sueldo/);
  });

  it('con menos recibos que el mes anterior, usa lo cargado y avisa', () => {
    const laborByMonth = { '2026-11': { total: 1000, count: 2 }, '2026-12': { total: 500, count: 1 } };
    const parcial = analyzePeriod(datos({ laborByMonth }), DICIEMBRE, HOY);
    expect(parcial.costoLaboral).toBe(500);
    expect(parcial.notes[0]).toBe('En diciembre hay 1 recibo de sueldo; en noviembre fueron 2.');
  });

  it('estima el alquiler con el del mes anterior, pero no repite un gasto puntual', () => {
    expect(dic.gastosFijos).toBe(600);
    expect(dic.notes[1]).toMatch(/Gastos fijos de diciembre que faltan cargar.*: Alquiler\.$/);
  });

  it('compara las ventas con los mismos días, pero no el resultado', () => {
    expect(dic.previous.range).toEqual({ startDate: '2026-11-01', endDate: '2026-11-22' });
    expect(dic.previous.ventas).toBe(14000);
    expect(dic.previous.resultado).toBeNull();
  });

  it('un mes viejo sin recibos no se estima: se avisa que faltan', () => {
    const viejo = analyzePeriod(datos({ laborByMonth: { '2026-09': { total: 900, count: 2 } } }), mes('2026-10', '31'), HOY);
    expect(viejo.costoLaboral).toBe(0);
    expect(viejo.hasMissingLabor).toBe(true);
    expect(viejo.monthsWithoutLabor).toEqual(['octubre']);
    expect(viejo.notes).toEqual([]);
  });
});

describe('los primeros días del mes, con el anterior a medio cargar', () => {
  const TRES = '2026-12-03';

  it('estima el alquiler de los dos meses con el último cargado', () => {
    const d = datos({ fixedExpenses: [gasto('2026-10', 'Alquiler', 600)] });
    expect(analyzePeriod(d, NOVIEMBRE, TRES).gastosFijos).toBe(600);
    expect(analyzePeriod(d, DICIEMBRE, TRES).gastosFijos).toBe(600);
  });

  it('estima los sueldos con el último mes completo, no con uno que tiene un solo recibo', () => {
    const laborByMonth = { '2026-10': { total: 5000, count: 5 }, '2026-11': { total: 1000, count: 1 } };
    const dic = analyzePeriod(datos({ laborByMonth }), DICIEMBRE, TRES);
    expect(dic.costoLaboral).toBe(5000);
    expect(dic.notes[0]).toMatch(/estimados con los de octubre/);
  });
});

describe('períodos que no son un mes', () => {
  it('"Últimos 30 días" cuenta los sueldos en proporción a los días de cada mes', () => {
    const laborByMonth = { '2026-11': { total: 3000, count: 1 }, '2026-12': { total: 3100, count: 1 } };
    const p = analyzePeriod(datos({ laborByMonth }), { startDate: '2026-11-23', endDate: HOY }, HOY);
    expect(p.costoLaboral).toBeCloseTo(800 + 2200);
  });

  it('no compara contra un período al que le faltan las primeras ventas', () => {
    const p = analyzePeriod(datos(), { startDate: '2026-01-01', endDate: '2026-12-31' }, HOY);
    expect(p.previous).toBeNull();
  });

  it('"Todo" va desde la primera venta hasta fin de este mes', () => {
    expect(resolveRange({ startDate: '', endDate: '' }, datos().sales, HOY)).toEqual({ startDate: '2026-10-01', endDate: '2026-12-31' });
  });

  it('"Todo" toma entero el primer mes si las ventas empiezan con él, y si no, desde la primera venta', () => {
    const todo = { startDate: '', endDate: '' };
    expect(resolveRange(todo, [venta('2026-01-02', 1)], HOY).startDate).toBe('2026-01-01');
    expect(resolveRange(todo, [venta('2026-08-20', 1)], HOY).startDate).toBe('2026-08-20');
  });

  it('"Todo" avisa si hay facturas de antes de las ventas', () => {
    const p = analyzePeriod(datos({ invoices: [factura('2026-05-10', 500)] }), { startDate: '', endDate: '' }, HOY);
    expect(p.compras).toBe(0);
    expect(p.notes.at(-1)).toMatch(/Se cuenta desde el 01\/10\/2026/);
  });

  it('sin ventas no inventa margen ni porcentajes', () => {
    const p = analyzePeriod(datos(), mes('2026-09'), HOY);
    expect(p.margenPct).toBeNull();
    expect(p.previous).toBeNull();
  });
});

describe('ventas que empezaron a cargarse a mitad de un mes', () => {
  const sueldos = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`2026-${String(i + 1).padStart(2, '0')}`, { total: 3100, count: 1 }]));
  const d = datos({ sales: [venta('2026-10-20', 14000), venta('2026-11-02', 14000), venta('2026-12-01', 14000)], fixedExpenses: [], laborByMonth: sueldos });

  it('"Este año" cuenta los sueldos desde la primera venta y lo avisa', () => {
    const p = analyzePeriod(d, { startDate: '2026-01-01', endDate: '2026-12-31' }, HOY);
    expect(p.costoLaboral).toBeCloseTo(3100 * (12 / 31) + 3100 * 2);
    expect(p.notes.at(-1)).toMatch(/Se cuenta desde el 20\/10\/2026/);
    expect(p.chosenRange.startDate).toBe('2026-01-01');
  });

  it('el primer mes del gráfico toma solo la parte de los sueldos que corresponde', () => {
    expect(computeMonthlyHistory(d, HOY)[0].resultado).toBeCloseTo(4000 - 1200);
  });

  it('un período anterior a todas las ventas no se mezcla con el que sí tiene', () => {
    expect(analyzePeriod(d, mes('2026-03', '31'), HOY).range).toEqual(mes('2026-03', '31'));
  });
});

describe('comparar un período que no es un mes', () => {
  it('compara las ventas, pero no el resultado', () => {
    const laborByMonth = { '2026-10': { total: 900, count: 1 }, '2026-11': { total: 900, count: 1 } };
    const d = datos({ sales: [venta('2026-10-12', 1000), venta('2026-11-01', 2000)], laborByMonth });
    const p = analyzePeriod(d, { startDate: '2026-11-01', endDate: '2026-11-20' }, HOY);
    expect(p.previous.ventas).toBe(1000);
    expect(p.previous.resultado).toBeNull();
  });
});

describe('mes a mes', () => {
  it('marca los meses con costos estimados', () => {
    expect(computeMonthlyHistory(datos(), HOY).map((m) => m.estimated)).toEqual([false, false, true]);
  });

  it('arranca en el primer mes con ventas y marca el mes en curso', () => {
    const historia = computeMonthlyHistory(datos(), HOY);
    expect(historia.map((m) => m.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(historia.map((m) => m.inProgress)).toEqual([false, false, true]);
    expect(historia[1].resultado).toBeCloseTo(6000);
  });

  it('un mes sin sueldos no muestra resultado', () => {
    const historia = computeMonthlyHistory(datos({ laborByMonth: { '2026-11': { total: 1000, count: 2 } } }), HOY);
    expect(historia[0].resultado).toBeNull();
  });
});

describe('ventas, deuda y ranking de gastos', () => {
  it('lo que vence esta semana se ve aunque haya muchas facturas vencidas', () => {
    const pendiente = (id, date) => ({ ...factura(date, 100), id, suppliers: { name: 'Bulonera', payment_term_days: 0 } });
    const vencidas = Array.from({ length: 12 }, (_, i) => pendiente(i, haceDias(40 + i)));
    const notaDeCredito = { ...pendiente(99, haceDias(5)), net_amount: '-50' };
    const p = computePending([...vencidas, pendiente(50, dentroDeDias(3)), notaDeCredito]);
    expect(p.dueSoon.items.map((i) => i.id)).toEqual([50]);
    expect(p.overdue.count).toBe(12);
    expect(p.overdue.amount).toBe(1200);
    expect(p.future.count).toBe(0);
  });

  it('la factura que vence hoy no está vencida, y la de ayer lleva un día', () => {
    const pendiente = (date) => ({ ...factura(date, 100), suppliers: { name: 'Bulonera', payment_term_days: 0 } });
    const p = computePending([pendiente(haceDias(0)), pendiente(haceDias(1))]);
    expect(p.dueSoon.count).toBe(1);
    expect(p.overdue.items.map((i) => i.daysOverdue)).toEqual([1]);
  });

  const sinCostos = { costoLaboral: 0, gastosPorCategoria: {}, months: [] };

  it('muestra los 10 gastos más grandes y junta el resto en "Otros"', () => {
    const compras = Array.from({ length: 12 }, (_, i) => ({ ...factura('2026-11-10', 100 * (i + 1)), suppliers: { name: `Proveedor ${i + 1}` } }));
    const filas = computeExpenseRanking(compras, sinCostos);
    expect(filas).toHaveLength(11);
    expect(filas[0].label).toBe('Proveedor 12');
    expect(filas.at(-1)).toMatchObject({ label: 'Otros (2 más)', amount: 300, isRest: true });
    expect(filas.reduce((total, f) => total + f.pct, 0)).toBeCloseTo(100);
  });

  it('avisa si los sueldos o los gastos fijos del ranking son estimados', () => {
    const dic = analyzePeriod(datos(), DICIEMBRE, HOY);
    expect(computeExpenseRanking([], dic)).toMatchObject([
      { label: 'Sueldos', amount: 1000, estimated: true }, { label: 'Alquiler', amount: 600, estimated: true },
    ]);
  });

  it('proyecta el cierre del mes en curso, salvo el último día', () => {
    const ventas = [venta('2026-12-01', 1000), venta('2026-12-10', 1000)];
    expect(computeSeasonalProjection(ventas, '2026-12-10').projected).toBeCloseTo(6200);
    expect(computeSeasonalProjection(ventas, '2026-12-31')).toBeNull();
  });

  it('proyecta según el año pasado solo si ese mes está completo', () => {
    const este = venta('2026-12-10', 1000);
    const completo = [venta('2025-12-02', 1000), venta('2025-12-20', 3000), este];
    const aMedias = [venta('2025-12-09', 1000), venta('2025-12-20', 3000), este];
    expect(computeSeasonalProjection(completo, '2026-12-10').projected).toBeCloseTo(4000);
    expect(computeSeasonalProjection(aMedias, '2026-12-10')).toMatchObject({ method: 'linear', projected: 3100 });
  });

  it('las notas de crédito bajan lo que se lleva cada proveedor', () => {
    const de = (neto) => ({ ...factura('2026-11-10', neto), suppliers: { name: 'Bulonera' } });
    expect(computeExpenseRanking([de(1000), de(-300)], sinCostos)[0].amount).toBe(700);
  });
});

describe('sueldos por mes', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('suma los recibos como los manda MySQL, sin descontar los adelantos', async () => {
    vi.spyOn(api, 'get').mockResolvedValue([
      {
        year: 2026, month: 9, hours_worked: '100.00', overtime_hours: '10.00', sunday_hours: '1.00', holiday_hours: '0.00',
        base_hourly_rate: '10.00', overtime_hourly_rate: '0.00', advances: '300.00', expenses: '[{"amount":50},{"amount":-20}]',
      },
      { year: 2026, month: 9, hours_worked: '50.00', base_hourly_rate: '10.00', overtime_hourly_rate: '0.00', expenses: null },
    ]);
    // 1000 de horas + 150 de extras (al 1,5) + 100 del domingo + 50 de gastos, y 500 del segundo recibo.
    expect(await getLaborCostByMonth()).toEqual({ '2026-09': { total: 1800, count: 2 } });
  });
});
