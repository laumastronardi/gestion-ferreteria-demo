// La fórmula del total de una factura es una sola: el formulario, el listado, los avisos y Análisis
// tienen que dar lo mismo para la misma boleta.
import { describe, it, expect } from 'vitest';
import {
  calculateInvoiceTotal,
  computeInvoiceTotals,
  getInvoiceIvaAmount,
} from '../../utils/invoiceCalculations';
import { enrichInvoiceWithCalculations } from '../../utils/invoiceUtils';
import { computeTotals } from '../../components/suppliers/invoiceFormKit';
import { invoiceBreakdown } from '../../components/suppliers/QuickInvoiceForm';
import { computePurchasesNetTotal } from '../../components/stats/metrics';

// Como llega de MySQL: importes en texto y booleanos 1/0.
const boleta = (datos) => ({
  net_amount: '0.00', iva_percentage: '0.00', iva_amount: '0.00',
  apply_gross_income: 0, gross_income_percentage: '4.00', discount: '0.00', other_charges: '0.00',
  ...datos,
});

const CASOS = [
  ['factura con IVA', { net_amount: '1000.00', iva_percentage: '21.00', iva_amount: '210.00' }, 1210],
  ['nota de crédito con IVA', { net_amount: '-1000.00', iva_percentage: '21.00', iva_amount: '-210.00' }, -1210],
  ['nota de crédito con IIBB',
    { net_amount: '-1000.00', iva_percentage: '21.00', iva_amount: '-210.00', apply_gross_income: 1 }, -1250],
  ['descuento en porcentaje',
    { net_amount: '100000.00', iva_percentage: '21.00', iva_amount: '21000.00', discount: '10.00' }, 108900],
  ['sin IVA, con otros cargos', { net_amount: '100000.00', other_charges: '5000.00' }, 105000],
  ['con todo', {
    net_amount: '1000.00', iva_percentage: '21.00', iva_amount: '210.00',
    apply_gross_income: 1, other_charges: '100.00', discount: '10.00',
  }, 1215],
  ['IVA sin importe guardado, solo el porcentaje', { net_amount: '1000.00', iva_percentage: '21.00' }, 1210],
];

describe('total de factura: todas las pantallas dan lo mismo', () => {
  it.each(CASOS)('%s', (_, datos, esperado) => {
    const inv = boleta(datos);
    const enriquecida = enrichInvoiceWithCalculations(inv);
    expect(computeTotals({ ...inv, apply_gross_income: !!inv.apply_gross_income }, inv.iva_percentage).total).toBeCloseTo(esperado);
    expect(enriquecida.total_amount).toBeCloseTo(esperado);
    expect(invoiceBreakdown(enriquecida).total).toBeCloseTo(esperado);
    expect(calculateInvoiceTotal(enriquecida)).toBeCloseTo(esperado);
  });

  it('Análisis resta la nota de crédito con su IVA', () => {
    const total = computePurchasesNetTotal([
      boleta({ net_amount: '5000.00', iva_percentage: '21.00', iva_amount: '1050.00' }),
      boleta({ net_amount: '-1000.00', iva_percentage: '21.00', iva_amount: '-210.00' }),
    ]);
    expect(total).toBeCloseTo(4840);
  });

  it('una nota de crédito con el IVA guardado en positivo igual lo resta', () => {
    const nc = boleta({ net_amount: '-1000.00', iva_amount: '210.00' });
    expect(getInvoiceIvaAmount(nc)).toBe(-210);
    expect(calculateInvoiceTotal(nc)).toBe(-1210);
  });

  it('acepta las facturas viejas con iva_21 / iva_10_5', () => {
    expect(computeInvoiceTotals({ net_amount: '1000', iva_21: '210' }).total).toBe(1210);
  });

  it('el IVA guardado manda sobre el calculado (redondeos de la factura en papel)', () => {
    expect(computeInvoiceTotals({ net_amount: '1000', iva_percentage: '21', iva_amount: '210.05' }).iva).toBe(210.05);
  });
});
