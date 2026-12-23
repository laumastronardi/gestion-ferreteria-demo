// El gráfico de Análisis no muestra un resultado al que le faltan costos.
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import ResultadoTab from '../../components/stats/ResultadoTab';

const HOY = '2026-12-22';
const mes = (key, resultado, estimated = false) => ({ key, inProgress: key === '2026-12', ventas: 40e6, resultado, estimated });
const texto = (data) => render(<ResultadoTab data={{ today: HOY, failed: [], ...data }} />).container.textContent;

describe('ventas y resultado mes a mes', () => {
  it('nombra los meses estimados', () => {
    expect(texto({ history: [mes('2026-10', 3e6), mes('2026-11', 2e6, true), mes('2026-12', 1e6, true)] }))
      .toMatch(/Resultado estimado en noviembre, diciembre:/);
  });

  it('si no se pudieron cargar los costos, no muestra ningún resultado', () => {
    const t = texto({ history: [mes('2026-11', 7.7e6), mes('2026-12', 6.6e6)], failed: ['los gastos fijos'] });
    expect(t).not.toMatch(/7,7|6,6/);
    expect(t).toMatch(/Sin resultado: hay costos que no se pudieron cargar/);
  });
});
