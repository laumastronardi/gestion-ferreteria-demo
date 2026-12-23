import { describe, it, expect, beforeEach } from 'vitest';
import { handle, resetDemo, storePdf } from '../../demo/localApi.js';

const ADMIN = 'demo:demo-admin';
const EMPLEADO = 'demo:demo-empleado';
const pdf = () => new File(['%PDF-1.4 demo'], 'demo.pdf', { type: 'application/pdf' });

beforeEach(() => resetDemo());

describe('API local de la demo', () => {
  it('arranca con operaciones en todos los estados', async () => {
    const { data } = await handle('GET', '/accounts/operations', null, ADMIN);
    const estados = new Set(data.map((o) => o.display_status));
    for (const e of ['pendiente', 'aprobada', 'facturada', 'por_vencer', 'vencida', 'pagada']) expect(estados).toContain(e);
  });

  it('presupuesto, aprobación, factura y pago con descuento dejan la operación pagada', async () => {
    const { data: op } = await handle('POST', '/accounts/operations', {
      customer_id: 4, budget_date: '2026-01-10', total_amount: 1000, pdf_key: await storePdf(pdf(), 'presupuestos'), pdf_name: 'p.pdf',
    }, EMPLEADO);
    expect(op.status).toBe('pendiente');
    await handle('POST', `/accounts/operations/${op.id}/approve`, null, EMPLEADO);
    const { data: facturada } = await handle('POST', `/accounts/operations/${op.id}/invoices`, {
      invoice_number: 'A-1', invoice_date: '2026-01-11', amount: 1000, pdf_key: await storePdf(pdf(), 'facturas'), pdf_name: 'f.pdf',
    }, EMPLEADO);
    const pago = { invoice_id: facturada.invoices[0].id, payment_date: '2026-01-12', method: 'efectivo', amount_settled: 1000 };
    const { data: pagada } = await handle('POST', `/accounts/operations/${op.id}/payments`, pago, EMPLEADO);
    expect(pagada.operation.status).toBe('pagada');
    expect(pagada.payments[0]).toMatchObject({ cash_amount: 900, discount_amount: 100 });
    await expect(handle('POST', `/accounts/operations/${op.id}/payments`, pago, EMPLEADO)).rejects.toMatchObject({ status: 409 });
  });

  it('el empleado no entra a las rutas de administración', async () => {
    for (const [m, r] of [['GET', '/users'], ['GET', '/clover/status'], ['POST', '/clover/sync'], ['POST', '/backups/dispatch']]) {
      await expect(handle(m, r, null, EMPLEADO)).rejects.toMatchObject({ status: 403 });
    }
    await expect(handle('GET', '/users', null, null)).rejects.toMatchObject({ status: 401 });
  });

  it('sincronizar dos veces el mismo rango da el mismo total', async () => {
    const url = '/clover/sync?startDate=2026-03-02&endDate=2026-03-07';
    const a = await handle('POST', url, null, ADMIN);
    const b = await handle('POST', url, null, ADMIN);
    expect(a.total_amount).toBeGreaterThan(0);
    expect(b.buckets).toEqual(a.buckets);
  });
});
