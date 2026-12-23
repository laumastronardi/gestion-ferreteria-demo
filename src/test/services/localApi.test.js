import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { handle, resetDemo } from '../../demo/localApi.js';
import { buildSeed } from '../../demo/buildSeed.js';
import { calculateInvoiceTotal } from '../../utils/invoiceCalculations.js';
import { addDays, getCurrentDateString } from '../../utils/dateTime.js';

const ADMIN = 'demo:demo-admin';
const EMPLEADO = 'demo:demo-empleado';
const get = (path, token = ADMIN) => handle('GET', path, null, token);
const post = (path, body, token = ADMIN) => handle('POST', path, body, token);

beforeEach(() => resetDemo());

describe('datos de ejemplo', () => {
  let db;
  beforeAll(() => { db = buildSeed(); });
  const today = getCurrentDateString();

  it('hay facturas pagas, vencidas y por vencer', () => {
    const term = Object.fromEntries(db.suppliers.map((s) => [s.id, s.payment_term_days]));
    const unpaid = db.invoices.filter((i) => i.payment_status !== 'Pagado').map((i) => addDays(i.invoice_date, term[i.supplier_id]));
    expect(db.invoices.length).toBeGreaterThan(unpaid.length);
    expect(unpaid.some((due) => due < today)).toBe(true);
    expect(unpaid.some((due) => due > today)).toBe(true);
  });

  it('nada queda en el futuro y entra en el navegador', () => {
    const dates = [...db.sales.map((s) => s.date), ...db.invoices.map((i) => i.invoice_date), ...db.transactions.map((t) => t.date)];
    expect(dates.every((d) => d <= today)).toBe(true);
    expect(JSON.stringify(db).length).toBeLessThan(2_500_000); // el tope de localStorage es de unos 5 millones
  });

  it('funciona en cualquier día del año', () => {
    for (const day of ['2027-01-01', '2028-02-29', '2027-12-31']) {
      const seed = buildSeed(day);
      expect(seed.receipts.length).toBe(seed.employees.length * 13);
      expect(seed.invoices.length).toBeGreaterThan(200);
    }
  });
});

describe('API local de la demo', () => {
  it('el empleado opera compras y nada más', async () => {
    expect((await get('/suppliers', EMPLEADO)).data.length).toBeGreaterThan(0);
    for (const path of ['/employees', '/receipts', '/daily-sales', '/daily-transactions', '/arca/status', '/clover/status', '/users', '/backups']) {
      await expect(get(path, EMPLEADO)).rejects.toMatchObject({ status: 403 });
      await expect(get(path, null)).rejects.toMatchObject({ status: 401 });
    }
  });

  it('dos recibos del mismo empleado y mes no se pueden cargar', async () => {
    const receipt = { employee_id: 1, month: 5, year: 2030, hours_worked: 160, base_hourly_rate: 1000 };
    await post('/receipts', receipt);
    await expect(post('/receipts', receipt)).rejects.toMatchObject({ status: 409 });
    expect(await post('/receipts/check', { employeeId: 1, month: 5, year: 2030 })).toEqual({ exists: true });
    expect((await get('/receipts/stats/5/2030')).month_total_paid).toBe(160000);
  });

  it('usa el valor hora vigente en cada mes', async () => {
    const nuevo = await post('/employees', { name: 'Nueva Persona' });
    await post('/hourly-rates', { employee_id: nuevo.id, base_hourly_rate: 100, overtime_hourly_rate: 150, effective_from_month: 11, effective_from_year: 2025 });
    await post('/hourly-rates', { employee_id: nuevo.id, base_hourly_rate: 200, overtime_hourly_rate: 300, effective_from_month: 3, effective_from_year: 2026 });
    const vigente = async (month, year) => (await get(`/hourly-rates/effective/${nuevo.id}/${month}/${year}`)).base_rate;
    expect([await vigente(10, 2025), await vigente(1, 2026), await vigente(3, 2026)]).toEqual([0, 100, 200]);
  });

  it('una nota de crédito resta y se puede filtrar por tipo', async () => {
    const base = { supplier_id: 1, invoice_number: '99', invoice_date: '2026-05-05', iva_percentage: 21 };
    const { data } = await post('/suppliers/invoices', { ...base, net_amount: -1000, iva_amount: -210 }, EMPLEADO);
    expect(data.invoice_type).toBe('credit_note');
    expect(calculateInvoiceTotal(data)).toBe(-1210);
    const { data: notas } = await get('/suppliers/invoices?invoiceType=credit_note&startDate=2026-05-05&endDate=2026-05-05');
    expect(notas.map((n) => n.id)).toContain(data.id);
    expect((await get('/suppliers/check-duplicate?supplierId=1&invoiceNumber=99&invoiceDate=2026-05-05')).data.id).toBe(data.id);
  });

  it('un proveedor con facturas no se borra', async () => {
    await expect(handle('DELETE', '/suppliers/1', null, EMPLEADO)).rejects.toMatchObject({ status: 400 });
  });

  it('sincronizar Clover dos veces no duplica ventas ni toca lo cargado a mano', async () => {
    const dia = addDays(getCurrentDateString(), -3);
    const ventas = async () => (await get(`/daily-sales?startDate=${addDays(dia, -6)}&endDate=${dia}`)).data;
    const antes = await ventas();
    const url = `/clover/sync?startDate=${addDays(dia, -6)}&endDate=${dia}`;
    const consulta = await post(`${url}&dryRun=1`);
    await post(url);
    await post(url);
    const despues = await ventas();
    expect(consulta.total_amount).toBeGreaterThan(0);
    expect(despues.length).toBe(antes.length);
    expect(despues.filter((v) => v.source === 'manual')).toEqual(antes.filter((v) => v.source === 'manual'));
  });

  it('una factura nueva aparece en los comprobantes al sincronizar, una sola vez', async () => {
    const hoy = getCurrentDateString();
    await post('/suppliers/invoices', { supplier_id: 1, invoice_number: '00777777', invoice_date: hoy, net_amount: 1000, iva_percentage: 21, iva_amount: 210 });
    await post('/arca/dispatch', {});
    await post('/arca/dispatch', {});
    const { rows } = await get('/arca/comprobantes?numero=777777&direccion=recibido');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ imp_total: 1210, iva_21: 210 });
    expect((await get('/arca/status')).synced_until).toBe(hoy);
  });

  it('los gastos cargados a la vez se guardan todos', async () => {
    await Promise.all([1, 2, 3].map((n) => post('/daily-transactions', { date: '2030-01-05', type: 'expense', category: 'rent', subcategory: '2030-01', amount: n })));
    const { data } = await get('/daily-transactions?subcategory=2030-01');
    expect(data.map((t) => t.amount).sort()).toEqual([1, 2, 3]);
    expect(new Set(data.map((t) => t.id)).size).toBe(3);
  });

  it('un grupo de gastos con ítems no se borra', async () => {
    await expect(handle('DELETE', '/fixed-expense-templates/groups/servicios', null, ADMIN)).rejects.toMatchObject({ status: 409 });
    const { data } = await post('/fixed-expense-templates', { label: 'Alarma', category: 'other_expenses', group_id: 'operativo' });
    expect(data.id).toBe('alarma');
  });
});
