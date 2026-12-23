import { describe, it, expect } from 'vitest';
import {
  validateCustomer,
  validateOperation,
  validateUploadRequest,
  validateSetting,
  validateInvoice,
  validatePayment,
  MAX_PDF_BYTES,
} from '../../../server/services/accounts/validate.js';

const KEY = 'cuentas/gestion_demo/presupuestos/2026/11/3f2b8c1e-9d4a-4b7e-8a21-5c6d7e8f9a0b.pdf';
const INVOICE_KEY = 'cuentas/gestion_demo/facturas/2026/11/3f2b8c1e-9d4a-4b7e-8a21-5c6d7e8f9a0b.pdf';

describe('validateCustomer', () => {
  it('acepta un cliente contado y le saca los días aunque vengan', () => {
    const r = validateCustomer({ name: '  Constructora Sur ', payment_type: 'contado', payment_term_days: 30 });
    expect(r.ok).toBe(true);
    expect(r.value.name).toBe('Constructora Sur');
    expect(r.value.payment_type).toBe('contado');
    expect(r.value.payment_term_days).toBeNull();
  });

  it('acepta un cliente con plazo de 30 días (número o string)', () => {
    expect(validateCustomer({ name: 'A', payment_type: 'plazo', payment_term_days: 30 }).value.payment_term_days).toBe(30);
    expect(validateCustomer({ name: 'A', payment_type: 'plazo', payment_term_days: '15' }).value.payment_term_days).toBe(15);
  });

  it.each([
    ['cero', 0],
    ['negativo', -5],
    ['decimal', 1.5],
    ['decimal como string', '1.5'],
    ['texto', '30 días'],
    ['vacío', ''],
    ['null', null],
    ['ausente', undefined],
  ])('rechaza plazo con días %s', (_, days) => {
    const r = validateCustomer({ name: 'A', payment_type: 'plazo', payment_term_days: days });
    expect(r.ok).toBe(false);
    expect(r.errors.payment_term_days).toMatch(/entero de días mayor a cero/);
  });

  it('exige nombre', () => {
    const r = validateCustomer({ name: '   ', payment_type: 'contado' });
    expect(r.ok).toBe(false);
    expect(r.errors.name).toBeTruthy();
  });

  it('exige una condición de pago conocida', () => {
    expect(validateCustomer({ name: 'A' }).errors.payment_type).toBeTruthy();
    expect(validateCustomer({ name: 'A', payment_type: 'fiado' }).errors.payment_type).toBeTruthy();
  });

  it('valida el email solo si viene', () => {
    expect(validateCustomer({ name: 'A', payment_type: 'contado', email: 'no-es-mail' }).errors.email).toBeTruthy();
    expect(validateCustomer({ name: 'A', payment_type: 'contado', email: 'a@b.com' }).ok).toBe(true);
    expect(validateCustomer({ name: 'A', payment_type: 'contado', email: '' }).value.email).toBeNull();
  });
});

describe('validateOperation', () => {
  const base = { customer_id: 3, channel: 'whatsapp', budget_date: '2026-11-07', pdf_key: KEY };

  it('acepta una operación completa y normaliza los opcionales', () => {
    const r = validateOperation({ ...base, budget_number: ' 1532 ', total_amount: '845000,50' });
    expect(r.ok).toBe(true);
    expect(r.value).toMatchObject({ customer_id: 3, channel: 'whatsapp', budget_number: '1532', total_amount: 845000.5 });
  });

  it('con folder, rechaza un PDF de la carpeta de otra base', () => {
    expect(validateOperation(base, { folder: 'gestion_demo' }).ok).toBe(true);
    const r = validateOperation(base, { folder: 'gestion_prod' });
    expect(r.ok).toBe(false);
    expect(r.errors.pdf_key).toBeTruthy();
  });

  it('número y total son opcionales', () => {
    const r = validateOperation(base);
    expect(r.ok).toBe(true);
    expect(r.value.budget_number).toBeNull();
    expect(r.value.total_amount).toBeNull();
  });

  it.each([
    ['sin cliente', { customer_id: undefined }, 'customer_id'],
    ['cliente inválido', { customer_id: 'abc' }, 'customer_id'],
    ['canal desconocido', { channel: 'telegram' }, 'channel'],
    ['sin fecha', { budget_date: undefined }, 'budget_date'],
    ['fecha imposible', { budget_date: '2026-02-31' }, 'budget_date'],
    ['fecha con otro formato', { budget_date: '07/11/2026' }, 'budget_date'],
    ['sin PDF', { pdf_key: undefined }, 'pdf_key'],
    ['clave de PDF ajena', { pdf_key: 'db-backups/2026/11/x.sql.gz' }, 'pdf_key'],
    ['PDF de factura en vez de presupuesto', { pdf_key: INVOICE_KEY }, 'pdf_key'],
    ['total negativo', { total_amount: -1 }, 'total_amount'],
    ['total no numérico', { total_amount: 'mucho' }, 'total_amount'],
  ])('rechaza %s', (_, override, field) => {
    const r = validateOperation({ ...base, ...override });
    expect(r.ok).toBe(false);
    expect(r.errors[field]).toBeTruthy();
  });
});

describe('validateUploadRequest', () => {
  it('acepta un PDF de hasta 10 MB', () => {
    expect(validateUploadRequest({ filename: 'presupuesto.PDF', size: MAX_PDF_BYTES }).ok).toBe(true);
  });

  it('rechaza archivos que no son PDF', () => {
    expect(validateUploadRequest({ filename: 'foto.jpg', size: 100 }).errors.filename).toBeTruthy();
  });

  it('el tipo por defecto es presupuestos y acepta facturas', () => {
    expect(validateUploadRequest({ filename: 'a.pdf', size: 10 }).value.kind).toBe('presupuestos');
    expect(validateUploadRequest({ filename: 'a.pdf', size: 10, kind: 'facturas' }).value.kind).toBe('facturas');
  });

  it('rechaza un tipo desconocido', () => {
    expect(validateUploadRequest({ filename: 'a.pdf', size: 10, kind: 'remitos' }).errors.kind).toBeTruthy();
  });

  it('rechaza PDFs de más de 10 MB y vacíos', () => {
    expect(validateUploadRequest({ filename: 'a.pdf', size: MAX_PDF_BYTES + 1 }).errors.size).toMatch(/10 MB/);
    expect(validateUploadRequest({ filename: 'a.pdf', size: 0 }).errors.size).toBeTruthy();
  });
});

describe('validateSetting', () => {
  it('acepta un entero positivo para una clave conocida', () => {
    expect(validateSetting('budget_validity_days', { value: 10 })).toEqual({ ok: true, errors: {}, value: 10 });
  });

  it('rechaza claves desconocidas (incluidas las del prototipo)', () => {
    expect(validateSetting('otra_cosa', { value: 10 }).errors.key).toBeTruthy();
    expect(validateSetting('toString', { value: 10 }).errors.key).toBeTruthy();
  });

  it.each([[0], [-1], [2.5], ['x'], [null], [366]])('rechaza días %p', (value) => {
    expect(validateSetting('due_soon_threshold_days', { value }).ok).toBe(false);
  });

  it.each([[0], [8], [10], [100], ['15']])('acepta cash_discount_pct %p', (value) => {
    expect(validateSetting('cash_discount_pct', { value }).ok).toBe(true);
  });

  it.each([[-1], [101], [7.5], ['x'], [null]])('rechaza cash_discount_pct %p', (value) => {
    const r = validateSetting('cash_discount_pct', { value });
    expect(r.ok).toBe(false);
    expect(r.errors.value).toMatch(/porcentaje/);
  });
});

describe('validateInvoice', () => {
  const base = {
    invoice_number: ' A-0001-00001234 ',
    invoice_date: '2026-11-05',
    amount: '100000',
    pdf_key: INVOICE_KEY,
    pdf_name: 'f.pdf',
  };

  it('acepta una factura completa y normaliza', () => {
    const r = validateInvoice(base, { folder: 'gestion_demo' });
    expect(r.ok).toBe(true);
    expect(r.value).toMatchObject({ invoice_number: 'A-0001-00001234', invoice_date: '2026-11-05', amount: 100000 });
    expect(r.value).not.toHaveProperty('customer_id');
  });

  it('el remito es opcional y se guarda recortado', () => {
    expect(validateInvoice(base).value.remito_number).toBeNull();
    expect(validateInvoice({ ...base, remito_number: '  R-0001-123 ' }).value.remito_number).toBe('R-0001-123');
  });

  it('acepta montos con coma decimal', () => {
    expect(validateInvoice({ ...base, amount: '1234,56' }).value.amount).toBe(1234.56);
  });

  it.each([
    ['sin número', { invoice_number: '  ' }, 'invoice_number'],
    ['sin fecha', { invoice_date: undefined }, 'invoice_date'],
    ['fecha imposible', { invoice_date: '2026-02-30' }, 'invoice_date'],
    ['sin monto', { amount: undefined }, 'amount'],
    ['monto vacío', { amount: '' }, 'amount'],
    ['monto cero', { amount: 0 }, 'amount'],
    ['monto negativo', { amount: -5 }, 'amount'],
    ['monto que redondea a cero', { amount: 0.001 }, 'amount'],
    ['monto no numérico', { amount: 'mucho' }, 'amount'],
    ['sin PDF', { pdf_key: undefined }, 'pdf_key'],
    ['PDF de presupuesto', { pdf_key: KEY }, 'pdf_key'],
  ])('rechaza %s', (_, override, field) => {
    const r = validateInvoice({ ...base, ...override });
    expect(r.ok).toBe(false);
    expect(r.errors[field]).toBeTruthy();
  });

  it('con folder, rechaza un PDF de otra base', () => {
    expect(validateInvoice(base, { folder: 'gestion_prod' }).errors.pdf_key).toBeTruthy();
  });

  it('con requireCustomer exige el cliente', () => {
    expect(validateInvoice(base, { requireCustomer: true }).errors.customer_id).toBeTruthy();
    const r = validateInvoice({ ...base, customer_id: '7' }, { requireCustomer: true });
    expect(r.ok).toBe(true);
    expect(r.value.customer_id).toBe(7);
  });
});

describe('validatePayment', () => {
  const base = { invoice_id: 12, method: 'transferencia', payment_date: '2026-11-08', amount_settled: 40000 };

  it('transferencia nunca lleva descuento', () => {
    const r = validatePayment({ ...base, discount_pct: 10 }, { defaultDiscountPct: 10 });
    expect(r.ok).toBe(true);
    expect(r.value).toEqual({ invoice_id: 12, method: 'transferencia', payment_date: '2026-11-08', amount_settled: 40000, discount_pct: null });
  });

  it('efectivo sin % usa el configurado', () => {
    expect(validatePayment({ ...base, method: 'efectivo' }, { defaultDiscountPct: 10 }).value.discount_pct).toBe(10);
    expect(validatePayment({ ...base, method: 'efectivo', discount_pct: '' }, { defaultDiscountPct: 8 }).value.discount_pct).toBe(8);
  });

  it('efectivo con % editado (incluido 0 y decimales)', () => {
    expect(validatePayment({ ...base, method: 'efectivo', discount_pct: 5 }).value.discount_pct).toBe(5);
    expect(validatePayment({ ...base, method: 'efectivo', discount_pct: 0 }, { defaultDiscountPct: 10 }).value.discount_pct).toBe(0);
    expect(validatePayment({ ...base, method: 'efectivo', discount_pct: '7,5' }).value.discount_pct).toBe(7.5);
  });

  it.each([
    ['sin factura', { invoice_id: undefined }, 'invoice_id'],
    ['factura inválida', { invoice_id: 'abc' }, 'invoice_id'],
    ['factura cero', { invoice_id: 0 }, 'invoice_id'],
    ['sin medio', { method: undefined }, 'method'],
    ['medio desconocido', { method: 'cheque' }, 'method'],
    ['sin fecha', { payment_date: undefined }, 'payment_date'],
    ['sin monto', { amount_settled: undefined }, 'amount_settled'],
    ['monto cero', { amount_settled: 0 }, 'amount_settled'],
    ['monto negativo', { amount_settled: -1 }, 'amount_settled'],
    ['descuento negativo', { method: 'efectivo', discount_pct: -1 }, 'discount_pct'],
    ['descuento mayor a 100', { method: 'efectivo', discount_pct: 101 }, 'discount_pct'],
    ['descuento no numérico', { method: 'efectivo', discount_pct: 'diez' }, 'discount_pct'],
  ])('rechaza %s', (_, override, field) => {
    const r = validatePayment({ ...base, ...override });
    expect(r.ok).toBe(false);
    expect(r.errors[field]).toBeTruthy();
  });
});

describe('validateOperation sin canal', () => {
  it('el canal ya no es obligatorio (queda null)', () => {
    const KEY_OK = 'cuentas/gestion_demo/presupuestos/2026/11/0b5c3c3e-3c3c-4c3c-8c3c-3c3c3c3c3c3c.pdf';
    const r = validateOperation({ customer_id: 3, budget_date: '2026-11-07', pdf_key: KEY_OK }, { folder: 'gestion_demo' });
    expect(r.errors.channel).toBeUndefined();
    expect(r.value.channel).toBeNull();
  });
});
