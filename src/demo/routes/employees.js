/** Empleados, valores por hora y recibos de sueldo. */
import { calcReceiptTotalPaid } from '../../../server/services/receipts/total.js';
import { MONTHS } from '../../constants/dates';
import { byId, fail, insert, newestFirst, now, num, pick, remove, sumBy } from '../helpers.js';

const RATE_FIELDS = ['base_hourly_rate', 'overtime_hourly_rate', 'effective_from_month', 'effective_from_year'];
const byStart = newestFirst('effective_from_year', 'effective_from_month');

const withEmployee = (db, r) => {
  const name = byId(db.employees, r.employee_id)?.name ?? null;
  return { ...r, employee_name: name, employees: name ? { name } : null };
};
const receiptOrder = newestFirst('year', 'created_at');
const receiptData = (body) => ({
  hours_worked: num(body.hours_worked), overtime_hours: num(body.overtime_hours),
  sunday_hours: num(body.sunday_hours), holiday_hours: num(body.holiday_hours),
  base_hourly_rate: num(body.base_hourly_rate), overtime_hourly_rate: num(body.overtime_hourly_rate),
  advances: num(body.advances), comments: body.comments || null, expenses: body.expenses || [], updated_at: now(),
});
const sameMonth = (month, year) => (r) => r.month === Number(month) && r.year === Number(year);
const findReceipt = (db, [employeeId, month, year]) =>
  db.receipts.filter(sameMonth(month, year)).find((r) => String(r.employee_id) === employeeId) || fail(404, 'No encontrado');

function totals(rows) {
  return {
    basic: sumBy(rows, (r) => num(r.hours_worked)),
    overtime: sumBy(rows, (r) => num(r.overtime_hours)),
    paid: sumBy(rows, calcReceiptTotalPaid),
  };
}

export const employeeRoutes = [
  ['GET', /^\/employees$/, ({ db }) => [...db.employees].sort((a, b) => a.name.localeCompare(b.name, 'es'))],
  ['POST', /^\/employees$/, ({ db, body }) => insert(db, 'employees', { name: body.name || '', role: body.role || null })],
  ['PUT', /^\/employees\/(\d+)$/, ({ db, params: [id], body }) =>
    Object.assign(byId(db.employees, id) || fail(404, 'No encontrado'), pick(body, ['name', 'role']))],
  ['DELETE', /^\/employees\/(\d+)$/, ({ db, params: [id] }) => {
    remove(db, 'employees', id);
    // Igual que en la base: con el empleado se van sus tarifas y sus recibos.
    db.rates = db.rates.filter((r) => String(r.employee_id) !== id);
    db.receipts = db.receipts.filter((r) => String(r.employee_id) !== id);
    return null;
  }],

  ['GET', /^\/hourly-rates\/employee\/(\d+)$/, ({ db, params: [id] }) => db.rates.filter((r) => String(r.employee_id) === id).sort(byStart)],
  ['GET', /^\/hourly-rates\/effective\/(\d+)\/(\d+)\/(\d+)$/, ({ db, params: [id, month, year] }) => {
    const period = Number(year) * 12 + Number(month);
    const rate = db.rates
      .filter((r) => String(r.employee_id) === id && r.effective_from_year * 12 + r.effective_from_month <= period)
      .sort(byStart)[0] || { base_hourly_rate: 0, overtime_hourly_rate: 0 };
    return {
      base_rate: rate.base_hourly_rate, overtime_rate: rate.overtime_hourly_rate,
      base_hourly_rate: rate.base_hourly_rate, overtime_hourly_rate: rate.overtime_hourly_rate,
    };
  }],
  ['POST', /^\/hourly-rates$/, ({ db, body }) =>
    insert(db, 'rates', { employee_id: Number(body.employee_id), ...Object.fromEntries(RATE_FIELDS.map((f) => [f, num(body[f])])) })],
  ['PUT', /^\/hourly-rates\/(\d+)$/, ({ db, params: [id], body }) =>
    Object.assign(byId(db.rates, id) || fail(404, 'No encontrado'), Object.fromEntries(RATE_FIELDS.map((f) => [f, num(body[f])])))],
  ['DELETE', /^\/hourly-rates\/(\d+)$/, ({ db, params: [id] }) => {
    remove(db, 'rates', id);
    return null;
  }],

  ['GET', /^\/receipts$/, ({ db, q }) => {
    const page = Number(q.get('page')) || 0;
    const size = Number(q.get('pageSize')) || 20;
    const rows = db.receipts
      .filter((r) => ['employeeId:employee_id', 'year:year', 'month:month'].every((pair) => {
        const [param, field] = pair.split(':');
        return !q.get(param) || String(r[field]) === q.get(param);
      }))
      .sort(receiptOrder);
    return {
      receipts: rows.slice(page * size, (page + 1) * size).map((r) => withEmployee(db, r)),
      totalCount: rows.length, totalPages: Math.ceil(rows.length / size),
    };
  }],
  ['GET', /^\/receipts\/by-year$/, ({ db }) => db.receipts],
  ['GET', /^\/receipts\/stats$/, ({ db }) => {
    const last = [...db.receipts].sort(newestFirst('year', 'month'))[0];
    const t = totals(last ? db.receipts.filter(sameMonth(last.month, last.year)) : []);
    return {
      last_month_basic_hours: t.basic, last_month_overtime_hours: t.overtime, last_month_total_paid: t.paid,
      last_month_name: last ? `${String(last.month).padStart(2, '0')}/${last.year}` : 'Sin datos', receipts_count: db.receipts.length,
    };
  }],
  ['GET', /^\/receipts\/stats\/(\d+)\/(\d+)$/, ({ db, params: [month, year] }) => {
    const rows = db.receipts.filter(sameMonth(month, year));
    const t = totals(rows);
    return {
      month_basic_hours: t.basic, month_overtime_hours: t.overtime, month_total_paid: t.paid,
      month_name: `${MONTHS[month - 1]} ${year}`, receipts_count: rows.length,
    };
  }],
  ['GET', /^\/receipts\/search$/, ({ db, q }) => {
    const term = (q.get('q') || '').toLowerCase();
    return db.receipts.map((r) => withEmployee(db, r))
      .filter((r) => `${r.comments || ''} ${r.employee_name}`.toLowerCase().includes(term))
      .sort(receiptOrder).slice(0, Number(q.get('limit')) || 50);
  }],
  ['GET', /^\/receipts\/employee\/(\d+)$/, ({ db, params: [id], q }) =>
    db.receipts.filter((r) => String(r.employee_id) === id).sort(receiptOrder)
      .slice(0, Number(q.get('limit')) || 50).map((r) => withEmployee(db, r))],
  ['GET', /^\/receipts\/one\/(\d+)\/(\d+)\/(\d+)$/, ({ db, params }) => withEmployee(db, findReceipt(db, params))],
  ['POST', /^\/receipts\/check$/, ({ db, body }) => ({
    exists: db.receipts.filter(sameMonth(body.month, body.year))
      .some((r) => String(r.employee_id) === String(body.employeeId) && String(r.id) !== String(body.excludeReceiptId)),
  })],
  ['POST', /^\/receipts$/, ({ db, body }) => {
    const key = { employee_id: Number(body.employee_id), month: Number(body.month), year: Number(body.year) };
    if (db.receipts.filter(sameMonth(key.month, key.year)).some((r) => r.employee_id === key.employee_id)) {
      fail(409, 'Ya existe un registro con esos datos');
    }
    return insert(db, 'receipts', { ...key, ...receiptData(body) });
  }],
  ['PUT', /^\/receipts\/by-employee\/(\d+)\/(\d+)\/(\d+)$/, ({ db, params, body }) => Object.assign(findReceipt(db, params), receiptData(body))],
  ['PUT', /^\/receipts\/(\d+)$/, ({ db, params: [id], body }) =>
    Object.assign(byId(db.receipts, id) || fail(404, 'No encontrado'), {
      employee_id: Number(body.employee_id), month: Number(body.month), year: Number(body.year), ...receiptData(body),
    })],
  ['DELETE', /^\/receipts\/(\d+)$/, ({ db, params: [id] }) => {
    remove(db, 'receipts', id);
    return null;
  }],
];
