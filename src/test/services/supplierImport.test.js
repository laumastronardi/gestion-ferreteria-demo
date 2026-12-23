// Importación de facturas desde Excel y corrección de las filas con error.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../services/api/suppliersApi.js', () => ({
  getSuppliers: vi.fn(),
  findOrCreateSupplier: vi.fn(),
  checkForDuplicateInvoice: vi.fn(),
  createSupplierInvoice: vi.fn(),
}));

import * as suppliersApi from '../../services/api/suppliersApi.js';
import { importSupplierInvoicesFromExcel } from '../../services/suppliers/import.js';
import { buildCorrectedInvoice, rowToForm } from '../../components/suppliers/errorCorrection.js';
import { enrichInvoiceWithCalculations } from '../../utils/invoiceUtils.js';

const PROVEEDOR = { id: 7, name: 'Proveedor Prueba' };
const FILA = {
  proveedor: 'Proveedor Prueba', fecha: '2026-11-10', nro_factura: '100', monto_factura: 1000,
  iva_percentage: 21, monto_iv: 210, apply_gross_income: false, payment_status: 'A pagar',
};

describe('importar el mismo Excel dos veces', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    suppliersApi.getSuppliers.mockResolvedValue({ data: [PROVEEDOR] });
    suppliersApi.findOrCreateSupplier.mockResolvedValue({ data: PROVEEDOR, error: null });
    suppliersApi.createSupplierInvoice.mockImplementation(async (data) => ({ data, error: null }));
  });

  it('una factura idéntica con IVA se saltea en vez de duplicarse con otro número', async () => {
    suppliersApi.checkForDuplicateInvoice.mockResolvedValue({
      data: { id: 1, net_amount: '1000.00', iva_amount: '210.00', discount: '0.00', other_charges: '0.00' },
    });
    const r = await importSupplierInvoicesFromExcel([{ ...FILA }]);
    expect(r.counters.duplicates_skipped).toBe(1);
    expect(suppliersApi.createSupplierInvoice).not.toHaveBeenCalled();
  });

  it('una factura nueva se guarda con su IVA', async () => {
    suppliersApi.checkForDuplicateInvoice.mockResolvedValue({ data: null });
    await importSupplierInvoicesFromExcel([{ ...FILA }]);
    expect(suppliersApi.createSupplierInvoice).toHaveBeenCalledWith(
      expect.objectContaining({ net_amount: 1000, iva_amount: 210, iva_percentage: 21 })
    );
  });
});

describe('corregir una fila con error', () => {
  const guardar = (fila) => buildCorrectedInvoice(rowToForm(fila, '2026-11-10'), PROVEEDOR.id);

  it('guarda el IVA y el descuento en porcentaje, y el total da lo mismo que en el Excel', () => {
    const factura = guardar({ ...FILA, dcto: 10 });
    expect(factura).toMatchObject({ iva_percentage: 21, iva_amount: 210, discount: 10 });
    expect(enrichInvoiceWithCalculations(factura).total_amount).toBeCloseTo(1089);
  });

  it('aplica IIBB solo si la fila lo tenía marcado', () => {
    expect(guardar(FILA).apply_gross_income).toBe(false);
    expect(guardar({ ...FILA, apply_gross_income: true }).apply_gross_income).toBe(true);
  });

  it('saca el porcentaje del importe si la fila no lo trae', () => {
    expect(guardar({ ...FILA, iva_percentage: null, monto_iv: 105 }).iva_percentage).toBe(10.5);
    expect(guardar({ ...FILA, monto_iv: 0 }).iva_amount).toBe(0);
  });

  it('respeta el importe de IVA de la fila: redondeos y alícuotas mezcladas', () => {
    expect(guardar({ ...FILA, monto_iv: 210.05 }).iva_amount).toBe(210.05);
    expect(guardar({ ...FILA, iva_percentage: null, monto_iv: 150 })).toMatchObject({ iva_percentage: 0, iva_amount: 150 });
  });

  it('una nota de crédito queda con el IVA en negativo', () => {
    expect(guardar({ ...FILA, monto_factura: -1000, iva_percentage: null, monto_iv: 210 })).toMatchObject({ iva_percentage: 21, iva_amount: -210 });
    expect(guardar({ ...FILA, monto_factura: -1000, monto_iv: -210 }).iva_amount).toBe(-210);
  });

  it('conserva el estado de pago de la fila', () => {
    expect(guardar({ ...FILA, payment_status: 'Pagado', payment_date: '2026-11-20' }))
      .toMatchObject({ payment_status: 'Pagado', payment_date: '2026-11-20' });
    expect(guardar({ ...FILA, payment_status: 'Pagado' }).payment_date).toBe('2026-11-10');
    expect(guardar(FILA).payment_date).toBeNull();
  });
});
