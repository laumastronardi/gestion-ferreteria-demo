/**
 * La API de la demo, resuelta en el navegador.
 *
 * Responde las mismas rutas y con el mismo formato que server/routes, y usa las
 * MISMAS reglas de negocio: validaciones, saldos, vencimientos y estados salen
 * de server/services/accounts, y el agrupado de ventas de server/services/clover.
 * Lo único que cambia es dónde se guarda (storage.js en lugar de MySQL y S3).
 */
import {
  addDays, cashSplit, computeBalance, displayStatus, fromCents, invoiceBalances,
  nextDueDate, persistedStatusFor, summarizeReceivables, toCents, todayAr,
} from '../../server/services/accounts/balance.js';
import {
  validateCustomer, validateInvoice, validateOperation, validatePayment, validateSetting,
} from '../../server/services/accounts/validate.js';
import { buildAccountsKey } from '../../server/services/accounts/keys.js';
import { aggregateDailyTotals, dayRangeToMs, DEFAULT_TIMEZONE, toLocalDate } from '../../server/services/clover/aggregate.js';
import { DEMO_MERCHANTS, demoGet } from '../../server/services/clover/demo.js';
import { resolveTender } from '../../server/services/clover/tenderMap.js';
import { CUSTOMERS, OPERATIONS, SETTINGS, USERS } from './seed.js';
import { loadFile, readDb, saveFile, writeDb } from './storage.js';
import { samplePdf } from './pdf.js';

const FOLDER = 'gestion_demo';
const MAX_BACKUPS = 5;

class ApiError extends Error {
  constructor(status, body) {
    super(body.error);
    this.status = status;
    this.body = body;
  }
}
const fail = (status, error, extra = {}) => {
  throw new ApiError(status, { error, ...extra });
};
const check = ({ ok, errors, value }) => (ok ? value : fail(400, 'Revisá los datos marcados', { fields: errors }));

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

// ------------------------------------------------------------------ datos

function insert(db, table, row) {
  const id = (db.seq[table] = (db.seq[table] || 0) + 1);
  const saved = { id, created_at: now(), ...row };
  db[table].push(saved);
  return saved;
}

function emptyDb() {
  return {
    seq: {}, users: USERS.map((u) => ({ ...u, created_at: now() })), settings: { ...SETTINGS },
    customers: [], operations: [], versions: [], invoices: [], payments: [], runs: [], backups: [],
  };
}

function seedDb() {
  const db = emptyDb();
  const [admin, employee] = db.users;
  const day = (n) => addDays(todayAr(), -n);
  CUSTOMERS.forEach((c) => insert(db, 'customers', { ...check(validateCustomer(c)), active: 1 }));

  OPERATIONS.forEach((o, i) => {
    const number = String(700 + i).padStart(8, '0');
    const op = insert(db, 'operations', {
      customer_id: o.customer + 1, origin: 'presupuesto', budget_number: number, budget_date: day(o.daysAgo),
      channel: o.channel, total_amount: o.total, status: 'pendiente', approved_at: null, approved_by: null, created_by: employee.id,
    });
    insert(db, 'versions', {
      operation_id: op.id, version_number: 1, pdf_key: buildAccountsKey(FOLDER, 'presupuestos'),
      pdf_name: `presupuesto-${number}.pdf`, pdf_size: 900, is_final: Boolean(o.approved || o.invoice),
    });
    if (!o.approved && !o.invoice) return;
    Object.assign(op, { status: 'aprobada', approved_at: `${day(o.daysAgo - 1)} 14:20:00`, approved_by: admin.id });
    if (!o.invoice) return;
    const invoice = addInvoice(db, op, {
      invoice_number: `0001-${String(1200 + i).padStart(8, '0')}`, remito_number: null, invoice_date: day(o.invoice),
      amount: o.total, pdf_key: buildAccountsKey(FOLDER, 'facturas'), pdf_name: `factura-${1200 + i}.pdf`,
    }, 900, admin.id);
    (o.pay || []).forEach((p) => addPayment(db, op, {
      invoice_id: invoice.id, payment_date: day(p.daysAgo), method: p.method, amount_settled: p.amount,
      discount_pct: p.method === 'efectivo' ? db.settings.cash_discount_pct : null,
    }, admin.id));
    recompute(db, op);
  });
  return db;
}

function getDb() {
  let db = readDb();
  if (!db) writeDb((db = seedDb()));
  return db;
}

/** Borra los cambios y vuelve a los datos de ejemplo. */
export function resetDemo() {
  writeDb(seedDb());
}

/** Guarda el PDF elegido y devuelve su clave (en la versión con servidor lo hace S3). */
export async function storePdf(file, kind) {
  const key = buildAccountsKey(FOLDER, kind);
  await saveFile(key, file);
  return key;
}

// ------------------------------------------------------------------ cuentas

const byId = (list, id) => list.find((x) => x.id === Number(id));
const userName = (db, id) => db.users.find((u) => u.id === id)?.full_name ?? null;
const activeOf = (list, opId) => list.filter((x) => x.operation_id === opId && !x.voided_at);

function addInvoice(db, op, value, pdfSize, userId) {
  const customer = byId(db.customers, op.customer_id);
  const hasTerm = customer.payment_type === 'plazo' && customer.payment_term_days > 0;
  return insert(db, 'invoices', {
    operation_id: op.id, invoice_number: value.invoice_number, remito_number: value.remito_number,
    invoice_date: value.invoice_date, amount: value.amount,
    due_date: hasTerm ? addDays(value.invoice_date, customer.payment_term_days) : null,
    pdf_key: value.pdf_key, pdf_name: value.pdf_name, pdf_size: pdfSize, created_by: userId, voided_at: null, voided_by: null,
  });
}

function addPayment(db, op, value, userId) {
  const cents = toCents(value.amount_settled);
  const cash = value.method === 'efectivo';
  const { cashCents, discountCents } = cash ? cashSplit(cents, value.discount_pct) : { cashCents: cents, discountCents: 0 };
  return insert(db, 'payments', {
    operation_id: op.id, invoice_id: value.invoice_id, payment_date: value.payment_date, method: value.method,
    amount_settled: fromCents(cents), cash_amount: fromCents(cashCents),
    discount_pct: cash ? value.discount_pct : null, discount_amount: fromCents(discountCents),
    created_by: userId, voided_at: null, voided_by: null,
  });
}

function recompute(db, op) {
  if (op.status === 'pendiente') return;
  const invoices = activeOf(db.invoices, op.id);
  const { balanceCents } = computeBalance(invoices, activeOf(db.payments, op.id));
  op.status = persistedStatusFor({ origin: op.origin, activeInvoices: invoices.length, balanceCents });
}

function operationRow(db, op) {
  const customer = byId(db.customers, op.customer_id);
  const version = db.versions.filter((v) => v.operation_id === op.id).at(-1);
  const invoices = db.invoices.filter((i) => i.operation_id === op.id);
  const payments = db.payments.filter((p) => p.operation_id === op.id);
  const active = invoices.filter((i) => !i.voided_at);
  const { invoicedCents, settledCents, balanceCents } = computeBalance(invoices, payments);
  const nextDue = active.length && balanceCents > 0 ? nextDueDate(invoices, payments) : null;
  const firstDate = (active.length ? active : invoices).map((i) => i.invoice_date).sort()[0] || null;
  return {
    ...op, customer_name: customer.name, payment_type: customer.payment_type, payment_term_days: customer.payment_term_days,
    approved_by_name: userName(db, op.approved_by), created_by_name: userName(db, op.created_by),
    version_id: version?.id ?? null, version_number: version?.version_number ?? null,
    pdf_name: version?.pdf_name ?? null, pdf_size: version?.pdf_size ?? null, is_final: version ? version.is_final : null,
    active_invoice_count: active.length, invoiced_total: fromCents(invoicedCents), settled_total: fromCents(settledCents),
    balance: fromCents(balanceCents), next_due_date: nextDue, first_invoice_date: firstDate, display_date: op.budget_date || firstDate,
    display_status: displayStatus({
      status: op.status, paymentType: customer.payment_type, nextDue, balanceCents,
      today: todayAr(), thresholdDays: db.settings.due_soon_threshold_days,
    }),
  };
}

function operationDetail(db, op) {
  const invoices = db.invoices.filter((i) => i.operation_id === op.id);
  const payments = db.payments.filter((p) => p.operation_id === op.id);
  const balances = invoiceBalances(invoices, payments);
  const names = (r) => ({ created_by_name: userName(db, r.created_by), voided_by_name: userName(db, r.voided_by) });
  return {
    operation: operationRow(db, op),
    invoices: invoices.map((i) => ({
      ...i, ...names(i),
      paid_total: fromCents(balances.get(i.id)?.paidCents || 0),
      balance: fromCents(balances.get(i.id)?.balanceCents || 0),
      active_payment_count: payments.filter((p) => p.invoice_id === i.id && !p.voided_at).length,
    })),
    payments: payments.map((p) => {
      const invoice = byId(db.invoices, p.invoice_id);
      return { ...p, ...names(p), invoice_number: invoice.invoice_number, remito_number: invoice.remito_number };
    }),
    defaults: { cash_discount_pct: db.settings.cash_discount_pct },
  };
}

const hasBalance = (op) => op.status === 'facturada' && op.active_invoice_count > 0 && op.balance > 0;
const getOp = (db, id) => byId(db.operations, id) || fail(404, 'Operación inexistente');
const activeCustomer = (db, id) => {
  if (!byId(db.customers, id)?.active) fail(400, 'Revisá los datos marcados', { fields: { customer_id: 'El cliente no existe o está dado de baja' } });
};

async function uploadedSize(key) {
  const file = await loadFile(key);
  if (!file) fail(400, 'Revisá los datos marcados', { fields: { pdf_key: 'El PDF no terminó de subirse. Volvé a elegirlo.' } });
  return file.size;
}

async function pdfUrl(row, lines) {
  if (!row) fail(404, 'Documento inexistente');
  const blob = (await loadFile(row.pdf_key)) || samplePdf(['Documento de demostracion', ...lines]);
  return { url: URL.createObjectURL(blob) };
}

function saveCustomer(db, body, existing) {
  const value = check(validateCustomer(body));
  if (value.code && db.customers.some((c) => c.code === value.code && c.id !== existing?.id)) {
    fail(409, 'Ya hay un cliente con ese código', { fields: { code: 'Ya hay un cliente con ese código' } });
  }
  if (!existing) return insert(db, 'customers', { ...value, active: 1 });
  return Object.assign(existing, value, body.active === undefined ? {} : { active: body.active ? 1 : 0 });
}

// ------------------------------------------------------------------ ventas de Clover

function syncClover(db, q) {
  const days = Math.min(Math.max(parseInt(q.get('days'), 10) || 2, 1), 90);
  const today = todayAr();
  const startDate = q.get('startDate') || q.get('endDate') || addDays(today, 1 - days);
  const endDate = q.get('endDate') || q.get('startDate') || today;
  if (startDate > endDate) fail(400, 'startDate no puede ser posterior a endDate');

  const { startMs, endMs } = dayRangeToMs(startDate, endDate);
  const filter = [`createdTime>=${startMs}`, `createdTime<=${endMs}`];
  const payments = DEMO_MERCHANTS.flatMap((m) =>
    demoGet(m, '/payments', { filter, limit: Infinity }).elements.map((p) => ({ ...p, posnet: m.numero })));
  const { buckets, stats, unmapped } = aggregateDailyTotals(payments);

  const dryRun = ['1', 'true'].includes(q.get('dryRun'));
  const run = {
    range_start: startDate, range_end: endDate, status: dryRun ? 'dry_run' : 'ok', trigger_src: 'manual',
    payments_count: stats.received, buckets_count: buckets.length, total_amount: stats.total_amount, unmapped,
  };
  if (!dryRun) insert(db, 'runs', { ...run, error: null });
  return { ...run, stats, manual_overlap: [], buckets, duration_ms: 0 };
}

// ------------------------------------------------------------------ rutas

const ACCOUNTS = [
  ['GET', /^\/accounts\/customers$/, ({ db, q }) => ({
    data: db.customers.filter((c) => q.get('include_inactive') === '1' || c.active).sort((a, b) => a.name.localeCompare(b.name, 'es')),
  })],
  ['POST', /^\/accounts\/customers$/, ({ db, body }) => ({ data: saveCustomer(db, body) })],
  ['PUT', /^\/accounts\/customers\/(\d+)$/, ({ db, body, id }) => ({
    data: saveCustomer(db, body, byId(db.customers, id) || fail(404, 'Cliente inexistente')),
  })],
  ['GET', /^\/accounts\/summary$/, ({ db }) => ({ data: summarizeReceivables(db.operations.map((o) => operationRow(db, o)).filter(hasBalance)) })],
  ['GET', /^\/accounts\/operations$/, ({ db, q }) => {
    const status = q.get('status');
    const customer = q.get('customer_id');
    return {
      data: db.operations
        .filter((o) => !customer || o.customer_id === Number(customer))
        .map((o) => operationRow(db, o))
        .filter((o) => !status || (status === 'con_saldo' ? hasBalance(o) : o.display_status === status))
        .sort((a, b) => (b.display_date || '').localeCompare(a.display_date || '') || b.id - a.id),
    };
  }],
  ['POST', /^\/accounts\/operations$/, async ({ db, body, user }) => {
    const value = check(validateOperation(body, { folder: FOLDER }));
    activeCustomer(db, value.customer_id);
    const size = await uploadedSize(value.pdf_key);
    const { pdf_key, pdf_name, ...data } = value;
    const op = insert(db, 'operations', {
      ...data, origin: 'presupuesto', status: 'pendiente', approved_at: null, approved_by: null, created_by: user.id,
    });
    insert(db, 'versions', { operation_id: op.id, version_number: 1, pdf_key, pdf_name, pdf_size: size, is_final: false });
    return { data: operationRow(db, op) };
  }],
  ['GET', /^\/accounts\/operations\/(\d+)$/, ({ db, id }) => ({ data: operationDetail(db, getOp(db, id)) })],
  ['POST', /^\/accounts\/operations\/(\d+)\/approve$/, ({ db, id, user }) => {
    const op = getOp(db, id);
    if (op.status !== 'pendiente') fail(409, 'Este presupuesto ya no está pendiente', { data: operationRow(db, op) });
    Object.assign(op, { status: 'aprobada', approved_at: now(), approved_by: user.id });
    db.versions.filter((v) => v.operation_id === op.id).forEach((v, i, all) => { v.is_final = i === all.length - 1; });
    return { data: operationRow(db, op) };
  }],
  ['POST', /^\/accounts\/operations\/(\d+)\/invoices$/, async ({ db, id, body, user }) => {
    const value = check(validateInvoice(body, { folder: FOLDER }));
    const op = getOp(db, id);
    if (op.status === 'pendiente') fail(409, 'El presupuesto tiene que estar aprobado antes de cargar la factura');
    addInvoice(db, op, value, await uploadedSize(value.pdf_key), user.id);
    recompute(db, op);
    return { data: operationDetail(db, op) };
  }],
  ['POST', /^\/accounts\/invoices$/, async ({ db, body, user }) => {
    const value = check(validateInvoice(body, { folder: FOLDER, requireCustomer: true }));
    activeCustomer(db, value.customer_id);
    const size = await uploadedSize(value.pdf_key);
    const op = insert(db, 'operations', {
      customer_id: value.customer_id, origin: 'factura', budget_number: null, budget_date: null, channel: null,
      total_amount: value.amount, status: 'facturada', approved_at: null, approved_by: null, created_by: user.id,
    });
    addInvoice(db, op, value, size, user.id);
    return { data: operationRow(db, op) };
  }],
  ['POST', /^\/accounts\/invoices\/(\d+)\/void$/, ({ db, id, user }) => {
    const invoice = byId(db.invoices, id) || fail(404, 'Factura inexistente');
    const op = getOp(db, invoice.operation_id);
    if (invoice.voided_at) fail(409, 'Esa factura ya estaba anulada');
    if (activeOf(db.payments, op.id).some((p) => p.invoice_id === invoice.id)) {
      fail(409, 'No se puede anular una factura que tiene pagos asociados. Anulá primero sus pagos.', { code: 'INVOICE_HAS_PAYMENTS' });
    }
    if (op.origin === 'factura' && activeOf(db.invoices, op.id).length <= 1) {
      fail(409, 'Es la única factura de esta operación. Cargá primero la factura correcta y después anulá esta.');
    }
    Object.assign(invoice, { voided_at: now(), voided_by: user.id });
    recompute(db, op);
    return { data: operationDetail(db, op) };
  }],
  ['POST', /^\/accounts\/operations\/(\d+)\/payments$/, ({ db, id, body, user }) => {
    const value = check(validatePayment(body, { defaultDiscountPct: db.settings.cash_discount_pct }));
    const op = getOp(db, id);
    const balance = invoiceBalances(activeOf(db.invoices, op.id), activeOf(db.payments, op.id)).get(value.invoice_id)?.balanceCents;
    if (balance === undefined) fail(409, 'Esa factura no está activa en esta operación. Cerrá y volvé a abrir el pago.', { code: 'INVOICE_NOT_ACTIVE' });
    if (toCents(value.amount_settled) > balance) {
      fail(409, balance > 0 ? 'El pago no puede superar el saldo de la factura.' : 'Esa factura ya está pagada.', {
        code: 'BALANCE_EXCEEDED', balance: fromCents(Math.max(balance, 0)),
      });
    }
    addPayment(db, op, value, user.id);
    recompute(db, op);
    return { data: operationDetail(db, op) };
  }],
  ['POST', /^\/accounts\/payments\/(\d+)\/void$/, ({ db, id, user }) => {
    const payment = byId(db.payments, id) || fail(404, 'Pago inexistente');
    if (payment.voided_at) fail(409, 'Ese pago ya estaba anulado');
    Object.assign(payment, { voided_at: now(), voided_by: user.id });
    const op = getOp(db, payment.operation_id);
    recompute(db, op);
    return { data: operationDetail(db, op) };
  }],
  ['GET', /^\/accounts\/versions\/(\d+)\/pdf$/, ({ db, id }) => {
    const version = byId(db.versions, id);
    const op = version && getOp(db, version.operation_id);
    return pdfUrl(version, [`Presupuesto ${op?.budget_number || ''}`, `Total: $ ${op?.total_amount ?? '-'}`]);
  }],
  ['GET', /^\/accounts\/invoices\/(\d+)\/pdf$/, ({ db, id }) => {
    const invoice = byId(db.invoices, id);
    return pdfUrl(invoice, [`Factura ${invoice?.invoice_number}`, `Total: $ ${invoice?.amount}`, 'No valido como factura']);
  }],
  ['GET', /^\/accounts\/send\/status$/, () => ({ data: { mail_configured: false } })],
  ['GET', /^\/accounts\/settings$/, ({ db }) => ({ data: Object.entries(db.settings).map(([setting_key, int_value]) => ({ setting_key, int_value })) })],
];

const publicUser = ({ id, email, full_name, role, is_active, created_at }) => ({ id, email, full_name, role, is_active, created_at });
const editUser = (change) => ({ db, id, body }) => {
  const user = db.users.find((u) => u.id === id) || fail(404, 'Usuario no encontrado');
  change(user, body);
  return { success: true, data: publicUser(user) };
};

const ADMIN = [
  ['PUT', /^\/accounts\/settings\/(\w+)$/, ({ db, id, body }) => {
    db.settings[id] = check(validateSetting(id, body));
    return { data: { setting_key: id, int_value: db.settings[id] } };
  }],
  ['POST', /^\/clover\/sync$/, ({ db, q }) => syncClover(db, q)],
  ['GET', /^\/clover\/status$/, ({ db }) => ({
    posnets: DEMO_MERCHANTS.map((m) => ({ posnet: m.numero, label: `Posnet ${m.numero}`, merchant_id: m.merchantId })),
    base_url: 'simulado', timezone: DEFAULT_TIMEZONE, today: toLocalDate(Date.now()), sync_start_date: null,
    runs: db.runs.slice(-10).reverse(),
  })],
  ['GET', /^\/clover\/tenders$/, () => ({
    tenders: DEMO_MERCHANTS.flatMap((m) => demoGet(m, '/tenders').elements.map((t) => {
      const { method, known } = resolveTender(t);
      return { posnet: m.numero, id: t.id, label: t.label, label_key: t.labelKey, enabled: t.enabled, payment_method: method, known, ignored: method === null };
    })),
    unknown_enabled: [],
  })],
  ['GET', /^\/users$/, ({ db }) => ({ success: true, data: db.users.filter((u) => u.is_active).map(publicUser) })],
  // En la demo no se guarda ninguna contraseña, ni siquiera cifrada.
  ['PUT', /^\/users\/([\w-]+)\/password$/, editUser(() => {})],
  ['PUT', /^\/users\/([\w-]+)\/role$/, editUser((user, body) => { user.role = body.role; })],
  ['PUT', /^\/users\/([\w-]+)\/status$/, editUser((user, body) => { user.is_active = body.isActive ? 1 : 0; })],
  ['DELETE', /^\/users\/([\w-]+)$/, editUser((user) => { user.is_active = 0; })],
  ['POST', /^\/auth\/register$/, ({ db, body }) => {
    if (db.users.some((u) => u.email === body.email && u.is_active)) fail(400, 'Ya existe un usuario activo con ese email');
    const user = { id: crypto.randomUUID(), email: body.email, full_name: body.fullName, role: body.role || 'empleado', is_active: 1, created_at: now() };
    db.users.push(user);
    return { success: true, user: publicUser(user) };
  }],
  ['GET', /^\/backups$/, ({ db }) => ({ data: db.backups.map(({ content, ...b }) => b).reverse() })],
  ['POST', /^\/backups\/dispatch$/, ({ db }) => {
    const { backups, ...rest } = db;
    const createdAt = new Date().toISOString();
    const content = JSON.stringify(rest, null, 2);
    const fileName = `gestion-demo-${createdAt.slice(0, 19).replace(/[:T]/g, '-')}.json`;
    db.backups = [...backups, { key: fileName, fileName, createdAt, size: content.length, origen: 'manual', content }].slice(-MAX_BACKUPS);
    return { dispatched: true, requestedAt: createdAt };
  }],
  ['GET', /^\/backups\/download$/, ({ db, q }) => {
    const backup = db.backups.find((b) => b.key === q.get('key')) || fail(404, 'Ese backup ya no existe (pudo haber vencido)');
    return { url: URL.createObjectURL(new Blob([backup.content], { type: 'application/json' })) };
  }],
];

/** Punto de entrada: mismo contrato que un pedido HTTP a /api. */
export async function handle(method, path, body, token) {
  const [route, search = ''] = path.split('?');
  const db = getDb();

  if (method === 'POST' && route === '/auth/login') {
    const user = db.users.find((u) => u.email === body?.email && u.is_active) || fail(401, 'Credenciales inválidas');
    return { success: true, token: `demo:${user.id}`, user: { id: user.id, email: user.email }, userProfile: publicUser(user) };
  }

  const user = db.users.find((u) => token === `demo:${u.id}` && u.is_active) || fail(401, 'Tu sesión venció. Ingresá de nuevo.');
  const match = (routes) => routes.find(([m, re]) => m === method && re.test(route));
  const adminRoute = match(ADMIN);
  if (adminRoute && user.role !== 'admin') fail(403, 'No tenés permisos para esta acción');
  const found = adminRoute || match(ACCOUNTS) || fail(404, 'Ruta inexistente');

  const result = await found[2]({ db, body: body || {}, user, q: new URLSearchParams(search), id: found[1].exec(route)[1] });
  if (method !== 'GET') writeDb(db);
  // Copia: quien recibe la respuesta no puede modificar los datos guardados.
  return JSON.parse(JSON.stringify(result));
}
