// Las tarjetas de Análisis no tienen que mostrar un número que engaña.
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SummaryCards from '../../components/stats/SummaryCards';
import { analyzePeriod, prepareData } from '../../components/stats/profit';
import { computePending, computeSeasonalProjection } from '../../components/stats/metrics';

const HOY = '2026-12-22';
const NOVIEMBRE = { startDate: '2026-11-01', endDate: '2026-11-30' };
const DICIEMBRE = { startDate: '2026-12-01', endDate: '2026-12-31' };
const venta = (date, amount) => ({ date, amount: String(amount) });

const mostrar = (range, { laborByMonth = { '2026-10': { total: 1000, count: 1 }, '2026-11': { total: 1000, count: 1 } }, failed = [] } = {}) => {
  const data = prepareData({
    sales: [venta('2026-10-01', 14000), venta('2026-11-02', 28000), venta('2026-12-01', 7000)],
    invoices: [], fixedExpenses: [], templates: [], laborByMonth,
  });
  const profit = analyzePeriod(data, range, HOY);
  const props = { profit, failed, today: HOY, pending: computePending([]), projection: computeSeasonalProjection(data.sales, HOY) };
  const { container } = render(<SummaryCards data={props} incomplete={failed.length > 0 || profit.hasMissingLabor} />);
  return container.textContent.replace(/\s/g, ' ');
};

describe('tarjetas de Análisis', () => {
  it('un mes cerrado muestra la ganancia y la compara, sin proyección', () => {
    const texto = mostrar(NOVIEMBRE);
    expect(texto).toMatch(/\$ 7\.000Ganancia, con un margen de 25,0%/);
    expect(texto).toMatch(/▲ \$ 4\.000 más que octubre/);
    expect(texto).not.toMatch(/el mes cierra en/);
  });

  it('el mes en curso proyecta el cierre y avisa que el resultado es estimado', () => {
    const texto = mostrar(DICIEMBRE);
    expect(texto).toMatch(/el mes cierra en \$ 9\.864/);
    expect(screen.getByText('Estimado')).toBeInTheDocument();
  });

  it('sin sueldos cargados no dice si ganó o perdió', () => {
    const texto = mostrar(NOVIEMBRE, { laborByMonth: {} });
    expect(texto).toMatch(/No hay sueldos cargados en noviembre/);
    expect(texto).not.toMatch(/Ganancia|Pérdida|Tenías que vender/);
  });

  it('si falló la carga, tampoco', () => {
    expect(mostrar(NOVIEMBRE, { failed: ['los gastos fijos'] })).not.toMatch(/Ganancia|Pérdida|Tenías que vender/);
  });

  it('un período sin nada cargado no muestra "$ 0"', () => {
    const texto = mostrar({ startDate: '2027-02-01', endDate: '2027-02-10' });
    expect(texto).toMatch(/Sin ventas.*Sin datos.*Sin datos/);
    expect(texto).not.toMatch(/\$ 0/);
  });
});
