// La tarjeta de IVA de Análisis nunca tiene que mostrar un $0 que no es cierto.
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import IvaCard from '../../components/stats/IvaCard';
import { api } from '../../api/client';

const HOY = '2026-12-22';
const DICIEMBRE = { startDate: '2026-12-01', endDate: '2026-12-31' };
const lado = (cantidad, iva_21) => ({ cantidad, total: 0, impuestos: { iva_21 } });
const ESTADO = { last_run: null, runs: [], synced_from: '2026-01-01', synced_until: '2026-12-21' };

const mostrar = (totales, estado = ESTADO, range = DICIEMBRE) => {
  vi.spyOn(api, 'get').mockImplementation(async (path) => {
    if (path.startsWith('/arca/status')) return estado;
    if (totales instanceof Error) throw totales;
    return totales;
  });
  render(<MemoryRouter><IvaCard range={range} today={HOY} /></MemoryRouter>);
};

describe('IVA en Análisis', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('muestra lo que hay que pagar y hasta cuándo están los comprobantes', async () => {
    mostrar({ emitido: lado(5, 1000000), recibido: lado(2, 400000) });
    expect(await screen.findByText('A pagar')).toBeInTheDocument();
    expect(screen.getByText(/600\.000/)).toBeInTheDocument();
    expect(screen.getByText('IVA de diciembre')).toBeInTheDocument();
    expect(screen.getByText(/sincronizados hasta el 21\/12\./)).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/arca/comprobantes/totales?from=2026-12-01&to=2026-12-31');
  });

  it('si las compras superan a las ventas, es a favor', async () => {
    mostrar({ emitido: lado(1, 100000), recibido: lado(2, 400000) });
    expect(await screen.findByText('A favor')).toBeInTheDocument();
    expect(screen.getByText('$ 300.000', { normalizer: (t) => t.replace(/\s/g, ' ') })).toBeInTheDocument();
  });

  it('sin comprobantes lo dice y no muestra importes', async () => {
    mostrar({ emitido: lado(0, 0), recibido: lado(0, 0) });
    expect(await screen.findByText('No hay comprobantes de ARCA en este período.')).toBeInTheDocument();
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it('si falla, avisa y no muestra importes', async () => {
    mostrar(new Error('Error 500'));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo calcular el IVA');
    expect(screen.queryByText(/\$/)).toBeNull();
  });
});
