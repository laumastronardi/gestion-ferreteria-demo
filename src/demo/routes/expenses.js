/** Gastos fijos: movimientos y la lista de ítems que se carga todos los meses. */
import { byId, fail, inRange, insert, newestFirst, now, num, pick, remove, sumBy } from '../helpers.js';

const order = newestFirst('date', 'created_at');
const FIELDS = ['date', 'type', 'category', 'subcategory', 'amount', 'description', 'reference_number', 'card_type', 'card_method'];
const transactionOf = (body) => ({ ...Object.fromEntries(FIELDS.map((f) => [f, body[f] || null])), amount: num(body.amount) });
const list = (rows) => ({ data: rows.sort(order), error: null });

function summary(db, month) {
  const total = (type) => sumBy(db.transactions.filter((t) => t.type === type && t.date.startsWith(month)), (t) => num(t.amount));
  const [year, m] = month.split('-').map(Number);
  return { year, month: m, total_income: total('income'), total_expenses: total('expense') };
}
const monthOf = ([month, year]) => `${year}-${month.padStart(2, '0')}`;

/** "Google Ads" -> "google_ads", sin repetir un identificador existente. */
function uniqueId(rows, label) {
  const base = label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'item';
  let id = base;
  for (let n = 2; byId(rows, id); n += 1) id = `${base}_${n}`;
  return id;
}
const nextOrder = (rows) => Math.max(-1, ...rows.map((r) => r.sort_order)) + 1;
const bySort = (a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label, 'es');
const requireLabel = (body) => body.label?.trim() || fail(400, 'El nombre es requerido');

export const expenseRoutes = [
  ['GET', /^\/daily-transactions$/, ({ db, q }) => list(db.transactions.filter((t) =>
    inRange(t.date, q.get('startDate'), q.get('endDate')) && (!q.get('subcategory') || t.subcategory === q.get('subcategory'))))],
  ['GET', /^\/daily-transactions\/day\/([\d-]+)$/, ({ db, params: [date] }) => list(db.transactions.filter((t) => t.date === date))],
  ['GET', /^\/daily-transactions\/month\/(\d+)\/(\d+)$/, ({ db, params }) => list(db.transactions.filter((t) => t.date.startsWith(monthOf(params))))],
  ['GET', /^\/daily-transactions\/monthly-summary\/(\d+)\/(\d+)$/, ({ db, params }) => ({ data: summary(db, monthOf(params)), error: null })],
  ['GET', /^\/daily-transactions\/monthly-summaries$/, ({ db }) => ({
    data: [...new Set(db.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse().map((m) => summary(db, m)), error: null,
  })],
  ['POST', /^\/daily-transactions\/recalculate-monthly\/(\d+)\/(\d+)$/, () => ({ success: true, error: null })], // se calcula al leer
  ['POST', /^\/daily-transactions$/, ({ db, body }) => ({ data: insert(db, 'transactions', transactionOf(body)), error: null })],
  ['PUT', /^\/daily-transactions\/(\d+)$/, ({ db, params: [id], body }) =>
    ({ data: Object.assign(byId(db.transactions, id) || fail(404, 'No encontrado'), transactionOf(body), { updated_at: now() }), error: null })],
  ['DELETE', /^\/daily-transactions\/(\d+)$/, ({ db, params: [id] }) => {
    remove(db, 'transactions', id);
    return { data: null, error: null };
  }],

  ['GET', /^\/fixed-expense-templates$/, ({ db }) =>
    ({ data: { groups: [...db.expenseGroups].sort(bySort), templates: [...db.expenseTemplates].sort(bySort) }, error: null })],
  ['POST', /^\/fixed-expense-templates\/groups$/, ({ db, body }) => {
    const label = requireLabel(body);
    const group = { id: uniqueId(db.expenseGroups, label), label, sort_order: nextOrder(db.expenseGroups) };
    db.expenseGroups.push(group);
    return { data: group, error: null };
  }],
  ['PUT', /^\/fixed-expense-templates\/groups\/(\w+)$/, ({ db, params: [id], body }) =>
    ({ data: Object.assign(byId(db.expenseGroups, id) || fail(404, 'Grupo no encontrado'), pick(body, ['label', 'sort_order'])), error: null })],
  ['DELETE', /^\/fixed-expense-templates\/groups\/(\w+)$/, ({ db, params: [id] }) => {
    const n = db.expenseTemplates.filter((t) => t.group_id === id).length;
    if (n) fail(409, `No se puede eliminar: tiene ${n} ítem(s). Moveló o eliminalo primero.`);
    remove(db, 'expenseGroups', id);
    return { data: null, error: null };
  }],
  ['POST', /^\/fixed-expense-templates$/, ({ db, body }) => {
    const label = requireLabel(body);
    if (!body.category) fail(400, 'La categoría es requerida');
    if (!byId(db.expenseGroups, body.group_id)) fail(400, 'El grupo no existe');
    const template = {
      id: uniqueId(db.expenseTemplates, label), label, category: body.category, group_id: body.group_id,
      sort_order: nextOrder(db.expenseTemplates.filter((t) => t.group_id === body.group_id)),
    };
    db.expenseTemplates.push(template);
    return { data: template, error: null };
  }],
  ['PUT', /^\/fixed-expense-templates\/(\w+)$/, ({ db, params: [id], body }) => ({
    data: Object.assign(byId(db.expenseTemplates, id) || fail(404, 'Ítem no encontrado'), pick(body, ['label', 'category', 'group_id', 'sort_order'])),
    error: null,
  })],
  ['DELETE', /^\/fixed-expense-templates\/(\w+)$/, ({ db, params: [id] }) => {
    remove(db, 'expenseTemplates', id);
    return { data: null, error: null };
  }],
];
