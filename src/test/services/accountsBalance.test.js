import { describe, it, expect } from 'vitest';
import {
  toCents,
  fromCents,
  cashSplit,
  computeBalance,
  nextDueDate,
  invoiceBalances,
  persistedStatusFor,
  displayStatus,
  addDays,
  todayAr,
  summarizeReceivables,
} from '../../../server/services/accounts/balance.js';
import { canCollect, matchesStatusFilter } from '../../components/accounts/format.js';

const inv = (id, amount, due_date = null, extra = {}) => ({ id, amount, due_date, invoice_date: '2026-11-01', ...extra });
const pay = (amount_settled, extra = {}) => ({ amount_settled, ...extra });

describe('toCents / fromCents', () => {
  it('convierte sin errores de punto flotante', () => {
    expect(toCents('0.1') + toCents('0.2')).toBe(30);
    expect(toCents(100000)).toBe(10000000);
    expect(toCents('1234.56')).toBe(123456);
    expect(toCents(null)).toBe(0);
    expect(fromCents(123456)).toBe(1234.56);
  });
});

describe('cashSplit', () => {
  it('saldo $100.000 con 10%: cobra $90.000 y descuenta $10.000', () => {
    expect(cashSplit(toCents(100000), 10)).toEqual({ cashCents: 9000000, discountCents: 1000000 });
  });

  it('con 5% editado: $95.000 y $5.000', () => {
    expect(cashSplit(toCents(100000), 5)).toEqual({ cashCents: 9500000, discountCents: 500000 });
  });

  it('redondea en el efectivo y la suma siempre cierra', () => {
    // 333,33 con 10% = 299,997 → 300,00 cobrado, 33,33 de descuento
    const r = cashSplit(33333, 10);
    expect(r).toEqual({ cashCents: 30000, discountCents: 3333 });
    for (const [cents, pct] of [[1, 10], [99999, 7.5], [12345, 33.33], [100, 0], [100, 100]]) {
      const s = cashSplit(cents, pct);
      expect(s.cashCents + s.discountCents).toBe(cents);
      expect(Number.isInteger(s.cashCents)).toBe(true);
    }
  });

  it('0% no descuenta y 100% descuenta todo', () => {
    expect(cashSplit(5000, 0)).toEqual({ cashCents: 5000, discountCents: 0 });
    expect(cashSplit(5000, 100)).toEqual({ cashCents: 0, discountCents: 5000 });
  });
});

describe('computeBalance', () => {
  it('escenario del spec: 150.000 facturado, 50.000 cancelado, saldo 100.000', () => {
    // transferencia 30.000 + efectivo que cancela 20.000 (18.000 cobrado + 2.000 descuento)
    const r = computeBalance([inv(1, '100000.00'), inv(2, '50000.00')], [pay('30000.00'), pay('20000.00')]);
    expect(r).toEqual({ invoicedCents: 15000000, settledCents: 5000000, balanceCents: 10000000 });
  });

  it('ignora facturas y pagos anulados', () => {
    const r = computeBalance(
      [inv(1, 100000, null, { voided_at: '2026-11-08 10:00:00' }), inv(2, 110000)],
      [pay(100000, { voided_at: '2026-11-08 10:00:00' }), pay(10000)]
    );
    expect(r).toEqual({ invoicedCents: 11000000, settledCents: 1000000, balanceCents: 10000000 });
  });

  it('sin registros, todo en cero', () => {
    expect(computeBalance()).toEqual({ invoicedCents: 0, settledCents: 0, balanceCents: 0 });
  });
});

describe('invoiceBalances', () => {
  it('saldo por factura según sus pagos activos', () => {
    const invoices = [inv(1, 100000), inv(2, 50000), inv(3, 10, null, { voided_at: '2026-11-02 00:00:00' })];
    const payments = [
      pay(30000, { invoice_id: 1 }),
      pay(20000, { invoice_id: 1, voided_at: '2026-11-03 00:00:00' }),
      pay(50000, { invoice_id: 2 }),
    ];
    const b = invoiceBalances(invoices, payments);
    expect(b.get(1)).toEqual({ paidCents: toCents(30000), balanceCents: toCents(70000) });
    expect(b.get(2)).toEqual({ paidCents: toCents(50000), balanceCents: 0 });
    expect(b.has(3)).toBe(false);
  });
});

describe('nextDueDate', () => {
  it('el vencimiento más cercano entre las facturas con saldo', () => {
    const invoices = [inv(2, 50000, '2026-12-10'), inv(1, 100000, '2026-11-10')];
    expect(nextDueDate(invoices, [])).toBe('2026-11-10');
  });

  it('una factura pagada no cuenta aunque venza antes', () => {
    const invoices = [inv(1, 100000, '2026-11-10'), inv(2, 50000, '2026-12-10')];
    expect(nextDueDate(invoices, [pay(100000, { invoice_id: 1 })])).toBe('2026-12-10');
  });

  it('el pago a otra factura no cubre la que vence', () => {
    const invoices = [inv(1, 100000, '2026-11-10'), inv(2, 50000, '2026-12-10')];
    expect(nextDueDate(invoices, [pay(50000, { invoice_id: 2 })])).toBe('2026-11-10');
  });

  it('pago parcial: la factura sigue vencible', () => {
    expect(nextDueDate([inv(1, 100000, '2026-11-10')], [pay(99999.99, { invoice_id: 1 })])).toBe('2026-11-10');
  });

  it('todo pagado → null', () => {
    expect(nextDueDate([inv(1, 100000, '2026-11-10')], [pay(100000, { invoice_id: 1 })])).toBeNull();
  });

  it('las facturas sin vencimiento no aportan fecha', () => {
    const invoices = [inv(1, 100, null), inv(2, 100, '2026-12-01')];
    expect(nextDueDate(invoices, [])).toBe('2026-12-01');
    expect(nextDueDate(invoices, [pay(100, { invoice_id: 2 })])).toBeNull();
  });

  it('ignora facturas anuladas', () => {
    const invoices = [inv(1, 100, '2026-11-01', { voided_at: '2026-11-02 00:00:00' }), inv(2, 100, '2026-12-01')];
    expect(nextDueDate(invoices, [])).toBe('2026-12-01');
  });
});

describe('persistedStatusFor', () => {
  it('sin facturas activas, una operación de presupuesto vuelve a aprobada', () => {
    expect(persistedStatusFor({ origin: 'presupuesto', activeInvoices: 0, balanceCents: 0 })).toBe('aprobada');
  });

  it('con saldo, facturada; con saldo cero, pagada', () => {
    expect(persistedStatusFor({ origin: 'presupuesto', activeInvoices: 1, balanceCents: 1 })).toBe('facturada');
    expect(persistedStatusFor({ origin: 'factura', activeInvoices: 2, balanceCents: 0 })).toBe('pagada');
  });
});

describe('displayStatus', () => {
  const base = { status: 'facturada', paymentType: 'plazo', nextDue: '2026-12-01', balanceCents: 10000000, thresholdDays: 3 };

  it.each([
    ['2026-11-27', 'facturada'], // faltan 4 días
    ['2026-11-28', 'por_vencer'], // borde del umbral
    ['2026-12-01', 'por_vencer'], // el día del vencimiento todavía no venció
    ['2026-12-02', 'vencida'],
  ])('el %s se ve %s', (today, expected) => {
    expect(displayStatus({ ...base, today })).toBe(expected);
  });

  it('contado nunca se ve por vencer ni vencida', () => {
    expect(displayStatus({ ...base, paymentType: 'contado', today: '2027-03-01' })).toBe('facturada');
  });

  it('pagada nunca se ve vencida', () => {
    expect(displayStatus({ ...base, status: 'pagada', balanceCents: 0, today: '2027-01-01' })).toBe('pagada');
  });

  it('sin saldo o sin vencimiento queda el persistido', () => {
    expect(displayStatus({ ...base, balanceCents: 0, today: '2027-01-01' })).toBe('facturada');
    expect(displayStatus({ ...base, nextDue: null, today: '2027-01-01' })).toBe('facturada');
  });

  it('pendiente y aprobada no cambian', () => {
    expect(displayStatus({ ...base, status: 'pendiente', today: '2027-01-01' })).toBe('pendiente');
    expect(displayStatus({ ...base, status: 'aprobada', today: '2027-01-01' })).toBe('aprobada');
  });

  it('umbral 0: solo vencida', () => {
    expect(displayStatus({ ...base, thresholdDays: 0, today: '2026-11-30' })).toBe('facturada');
    expect(displayStatus({ ...base, thresholdDays: 0, today: '2026-12-01' })).toBe('por_vencer');
  });
});

describe('addDays', () => {
  it.each([
    ['2026-11-01', 30, '2026-12-01'],
    ['2026-12-15', 30, '2027-01-14'], // cambio de año
    ['2026-01-31', 1, '2026-02-01'], // cambio de mes
    ['2028-02-28', 1, '2028-02-29'], // bisiesto
    ['2026-02-28', 1, '2026-03-01'],
    ['2026-12-01', -3, '2026-11-28'],
    ['2026-11-30', 0, '2026-11-30'],
  ])('%s + %i = %s', (ymd, n, expected) => {
    expect(addDays(ymd, n)).toBe(expected);
  });
});

describe('todayAr', () => {
  it('usa la fecha argentina aunque en UTC ya sea el día siguiente', () => {
    // 02:00 UTC del 2/12 = 23:00 del 1/12 en Argentina (UTC-3)
    expect(todayAr(new Date(Date.UTC(2026, 11, 2, 2, 0)))).toBe('2026-12-01');
    expect(todayAr(new Date(Date.UTC(2026, 11, 2, 3, 0)))).toBe('2026-12-02');
  });
});

describe('summarizeReceivables', () => {
  const op = (customer_id, balance, display_status = 'facturada') => ({ customer_id, balance, display_status });

  it('sin operaciones devuelve ceros', () => {
    expect(summarizeReceivables([])).toEqual({
      totals: { receivable: { amount: 0, count: 0 }, overdue: { amount: 0, count: 0 }, due_soon: { amount: 0, count: 0 } },
      by_customer: [],
    });
  });

  it('suma por cobrar, vencido y por vencer, en total y por cliente, sin errores de coma flotante', () => {
    const r = summarizeReceivables([op(1, 0.1), op(1, 0.2, 'vencida'), op(2, 1000.55, 'por_vencer')]);
    expect(r.totals.receivable).toEqual({ amount: 1000.85, count: 3 });
    expect(r.totals.overdue).toEqual({ amount: 0.2, count: 1 });
    expect(r.totals.due_soon).toEqual({ amount: 1000.55, count: 1 });
    const c1 = r.by_customer.find((c) => c.customer_id === 1);
    expect(c1.receivable).toEqual({ amount: 0.3, count: 2 });
    expect(c1.overdue).toEqual({ amount: 0.2, count: 1 });
    expect(c1.due_soon).toEqual({ amount: 0, count: 0 });
  });
});

describe('canCollect / matchesStatusFilter (format.js)', () => {
  const base = { status: 'facturada', active_invoice_count: 1, balance: 100, display_status: 'vencida' };

  it('solo facturadas con factura activa y saldo', () => {
    expect(canCollect(base)).toBe(true);
    expect(canCollect({ ...base, balance: 0 })).toBe(false);
    expect(canCollect({ ...base, active_invoice_count: 0 })).toBe(false);
    expect(canCollect({ ...base, status: 'aprobada' })).toBe(false);
    expect(canCollect(null)).toBe(false);
  });

  it('con_saldo incluye vencidas y por vencer; los estados filtran por el visible', () => {
    expect(matchesStatusFilter(base, '')).toBe(true);
    expect(matchesStatusFilter(base, 'con_saldo')).toBe(true);
    expect(matchesStatusFilter(base, 'vencida')).toBe(true);
    expect(matchesStatusFilter(base, 'facturada')).toBe(false);
    expect(matchesStatusFilter({ ...base, status: 'pagada', balance: 0, display_status: 'pagada' }, 'con_saldo')).toBe(false);
  });
});

import { parseAmountInput, toCents as uiToCents } from '../../components/accounts/format.js';

describe('parseAmountInput (campos de importe del navegador)', () => {
  it.each([
    ['14.330,50', 14330.5],
    ['14330,5', 14330.5],
    ['14.330', 14330],
    ['1.234.567', 1234567],
    ['$ 14.330', 14330],
    ['14330.5', 14330.5],
    ['28660', 28660],
    [' 1000 ', 1000],
    [28660, 28660],
  ])('%p -> %p', (input, out) => expect(parseAmountInput(input)).toBe(out));

  it.each([[''], ['abc'], ['12,3,4'], ['-5']])('%p no es un importe', (input) => {
    expect(Number.isNaN(parseAmountInput(input))).toBe(true);
  });

  it('toCents usa el mismo formato', () => {
    expect(uiToCents('14.330,50')).toBe(1433050);
    expect(uiToCents('abc')).toBe(0);
  });
});
