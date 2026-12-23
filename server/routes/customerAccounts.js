import { Router } from 'express';
import { reportError } from '../services/monitoring/sentry.js';
import { pool, query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { buildAccountsKey, parseAccountsKey } from '../services/accounts/keys.js';
import {
  validateCustomer,
  validateOperation,
  validateInvoice,
  validatePayment,
  validateUploadRequest,
  validateSetting,
  validateSendMail,
  MAX_PDF_BYTES,
} from '../services/accounts/validate.js';
import { sendMail, isMailConfigured, MailConfigError } from '../services/mail/mailer.js';
import {
  summarizeReceivables,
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
} from '../services/accounts/balance.js';
import {
  createUploadPost,
  headPdf,
  getAccountsFolder,
  getPdfViewUrl,
  getPdfBuffer,
  AccountsStorageConfigError,
  PDF_CONTENT_TYPE,
} from '../services/storage/accountsS3.js';

/**
 * Cuentas corrientes — Etapa 1: clientes, presupuestos con PDF y aprobación.
 * Etapa 2: facturas, pagos, saldo y vencimientos.
 *
 * Admin y empleado operan todo el módulo, así que alcanza con authMiddleware;
 * solo la modificación de la configuración exige rol admin en el servidor.
 */

const router = Router();
router.use(authMiddleware);

/**
 * Vocabulario completo que ve el usuario. Persistidos (hitos): pendiente,
 * aprobada, facturada, pagada. Derivados al leer: por_vencer, vencida.
 * presupuesto_vencido queda para la Etapa 5.
 */
export const OPERATION_STATUSES = [
  'pendiente',
  'presupuesto_vencido',
  'aprobada',
  'facturada',
  'por_vencer',
  'vencida',
  'pagada',
];

function handleError(res, err, contexto) {
  if (err instanceof AccountsStorageConfigError) {
    return res.status(500).json({ error: err.message, code: 'ACCOUNTS_STORAGE_CONFIG' });
  }
  console.error(`Cuentas: error al ${contexto}:`, err);
  reportError(err, res.req);
  return res.status(500).json({ error: `No se pudo ${contexto}` });
}

function validationError(res, errors) {
  return res.status(400).json({ error: 'Revisá los datos marcados', fields: errors });
}

function duplicateCodeError(res) {
  return res.status(409).json({ error: 'Ya hay un cliente con ese código', fields: { code: 'Ya hay un cliente con ese código' } });
}

function parseId(v) {
  return /^\d+$/.test(String(v)) ? Number(v) : null;
}

/** Error con status HTTP que se lanza dentro de una transacción y se responde tal cual. */
class HttpError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

const moneyFormatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const formatMoney = (cents) => moneyFormatter.format(fromCents(cents));

/**
 * Confirma que el PDF realmente llegó a S3, que es PDF y cuánto pesa.
 * Devuelve `{ size }` o `{ error }` (mensaje para el campo pdf_key).
 */
async function checkUploadedPdf(key) {
  const head = await headPdf(key);
  if (!head) return { error: 'El PDF no terminó de subirse. Volvé a elegirlo.' };
  if (head.contentType !== PDF_CONTENT_TYPE || head.size <= 0 || head.size > MAX_PDF_BYTES) {
    return { error: 'El archivo subido no es un PDF válido de hasta 10 MB' };
  }
  return { size: head.size };
}

async function getIntSetting(key, fallback) {
  const row = await queryOne('SELECT int_value FROM account_settings WHERE setting_key = ?', [key]);
  return row ? Number(row.int_value) : fallback;
}

// ---------------------------------------------------------------- clientes

router.get('/customers', async (req, res) => {
  try {
    const includeInactive = req.query.include_inactive === '1';
    const rows = await query(
      `SELECT id, name, code, phone, email, cuit, payment_type, payment_term_days, notes, active, created_at, updated_at
         FROM customers ${includeInactive ? '' : 'WHERE active = 1'}
        ORDER BY name`
    );
    res.json({ data: rows });
  } catch (err) {
    handleError(res, err, 'listar los clientes');
  }
});

router.post('/customers', async (req, res) => {
  try {
    const { ok, errors, value } = validateCustomer(req.body);
    if (!ok) return validationError(res, errors);

    const result = await query(
      `INSERT INTO customers (name, code, phone, email, cuit, payment_type, payment_term_days, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [value.name, value.code, value.phone, value.email, value.cuit, value.payment_type, value.payment_term_days, value.notes, req.user.id]
    );
    const row = await queryOne('SELECT * FROM customers WHERE id = ?', [result.insertId]);
    res.status(201).json({ data: row });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return duplicateCodeError(res);
    handleError(res, err, 'crear el cliente');
  }
});

/** La baja es lógica (`active`); las operaciones del cliente se conservan siempre. */
router.put('/customers/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Cliente inexistente' });

    const { ok, errors, value } = validateCustomer(req.body);
    if (!ok) return validationError(res, errors);

    const active = req.body.active === undefined ? null : req.body.active ? 1 : 0;
    const result = await query(
      `UPDATE customers
          SET name = ?, code = ?, phone = ?, email = ?, cuit = ?, payment_type = ?, payment_term_days = ?, notes = ?,
              active = COALESCE(?, active)
        WHERE id = ?`,
      [value.name, value.code, value.phone, value.email, value.cuit, value.payment_type, value.payment_term_days, value.notes, active, id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Cliente inexistente' });

    const row = await queryOne('SELECT * FROM customers WHERE id = ?', [id]);
    res.json({ data: row });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return duplicateCodeError(res);
    handleError(res, err, 'guardar el cliente');
  }
});

// ---------------------------------------------------------------- subidas

/** Devuelve un presigned POST: el navegador sube el PDF directo a S3. */
router.post('/uploads', async (req, res) => {
  try {
    const { ok, errors, value } = validateUploadRequest(req.body);
    if (!ok) return validationError(res, errors);

    const post = await createUploadPost(buildAccountsKey(getAccountsFolder(), value.kind));
    res.json(post);
  } catch (err) {
    handleError(res, err, 'preparar la subida del PDF');
  }
});

// ---------------------------------------------------------------- operaciones

// Los JOIN contra user_profiles fuerzan la collation: la base mezcla tablas
// utf8mb4_0900_ai_ci (user_profiles, las más viejas) y utf8mb4_unicode_ci (las
// nuevas), y sin COLLATE MySQL falla con "Illegal mix of collations".
const OPERATION_SELECT = `
  SELECT o.id, o.customer_id, c.name AS customer_name, c.payment_type, c.payment_term_days,
         o.origin, o.budget_number, o.budget_date, o.channel,
         o.total_amount, o.status, o.approved_at, o.approved_by, ap.full_name AS approved_by_name,
         o.created_by, cr.full_name AS created_by_name, o.created_at,
         v.id AS version_id, v.version_number, v.pdf_name, v.pdf_size, v.is_final
    FROM account_operations o
    JOIN customers c ON c.id = o.customer_id
    LEFT JOIN user_profiles ap ON ap.id = o.approved_by COLLATE utf8mb4_unicode_ci
    LEFT JOIN user_profiles cr ON cr.id = o.created_by COLLATE utf8mb4_unicode_ci
    LEFT JOIN budget_versions v
           ON v.operation_id = o.id
          AND v.version_number = (SELECT MAX(v2.version_number) FROM budget_versions v2 WHERE v2.operation_id = o.id)`;

function formatOperation(row) {
  if (!row) return row;
  return {
    ...row,
    total_amount: row.total_amount == null ? null : Number(row.total_amount),
    is_final: row.is_final == null ? null : Boolean(row.is_final),
  };
}

/**
 * Suma a cada operación sus cifras de cobro: totales, saldo, próximo
 * vencimiento y el estado que ve el usuario (`display_status`, el que se
 * muestra y filtra; `status` sigue siendo el hito persistido). Vencimiento y
 * estado derivado se calculan en JS sobre las facturas activas (volumen chico),
 * con la fecha de hoy en Argentina (todayAr).
 */
async function enrichOperations(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [[invoices], [payments], thresholdDays] = await Promise.all([
    pool.query(
      'SELECT id, operation_id, amount, invoice_date, due_date, voided_at FROM account_invoices WHERE operation_id IN (?)',
      [ids]
    ),
    pool.query('SELECT operation_id, invoice_id, amount_settled, voided_at FROM account_payments WHERE operation_id IN (?)', [ids]),
    getIntSetting('due_soon_threshold_days', 3),
  ]);
  const today = todayAr();

  const group = (list) => {
    const m = new Map();
    for (const r of list) {
      if (!m.has(r.operation_id)) m.set(r.operation_id, []);
      m.get(r.operation_id).push(r);
    }
    return m;
  };
  const invByOp = group(invoices);
  const payByOp = group(payments);

  return rows.map((raw) => {
    const row = formatOperation(raw);
    const opInvoices = invByOp.get(row.id) || [];
    const active = opInvoices.filter((i) => !i.voided_at);
    const opPayments = payByOp.get(row.id) || [];
    const { invoicedCents, settledCents, balanceCents } = computeBalance(opInvoices, opPayments);
    const nextDue = active.length && balanceCents > 0 ? nextDueDate(opInvoices, opPayments) : null;
    // Fecha de la operación: la del presupuesto o, si nació de una factura, la de su primera factura.
    const dates = (active.length ? active : opInvoices).map((i) => i.invoice_date).sort();
    return {
      ...row,
      active_invoice_count: active.length,
      invoiced_total: fromCents(invoicedCents),
      settled_total: fromCents(settledCents),
      balance: fromCents(balanceCents),
      next_due_date: nextDue,
      first_invoice_date: dates[0] || null,
      display_date: row.budget_date || dates[0] || null,
      display_status: displayStatus({
        status: row.status,
        paymentType: row.payment_type,
        nextDue,
        balanceCents,
        today,
        thresholdDays,
      }),
    };
  });
}

async function loadOperationRow(id) {
  const row = await queryOne(`${OPERATION_SELECT} WHERE o.id = ?`, [id]);
  if (!row) return null;
  const [enriched] = await enrichOperations([row]);
  return enriched;
}

/** Filtro especial del listado: operaciones facturadas con saldo pendiente (vencidas o no). */
const WITH_BALANCE_FILTER = 'con_saldo';
const hasPendingBalance = (op) => op.status === 'facturada' && op.active_invoice_count > 0 && op.balance > 0;

/**
 * Resumen de lo que hay para cobrar, total y por cliente: saldo pendiente,
 * vencido y por vencer (importe y cantidad de operaciones). Se calcula con las
 * mismas cifras que el listado (enrichOperations) sobre las operaciones facturadas.
 */
router.get('/summary', async (req, res) => {
  try {
    const rows = await query(`${OPERATION_SELECT} WHERE o.status = 'facturada'`);
    const ops = (await enrichOperations(rows)).filter(hasPendingBalance);
    res.json({ data: summarizeReceivables(ops) });
  } catch (err) {
    handleError(res, err, 'calcular el resumen de cobros');
  }
});

router.get('/operations', async (req, res) => {
  try {
    const where = [];
    const params = [];

    const status = req.query.status || null;
    if (status && !OPERATION_STATUSES.includes(status) && status !== WITH_BALANCE_FILTER) {
      return res.status(400).json({ error: 'Estado desconocido' });
    }
    if (req.query.customer_id) {
      const customerId = parseId(req.query.customer_id);
      if (!customerId) return res.status(400).json({ error: 'Cliente inválido' });
      where.push('o.customer_id = ?');
      params.push(customerId);
    }

    const rows = await query(`${OPERATION_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`, params);
    // El filtro de estado va sobre el estado visible (por_vencer y vencida se derivan al leer).
    const data = (await enrichOperations(rows))
      .filter((op) => !status || (status === WITH_BALANCE_FILTER ? hasPendingBalance(op) : op.display_status === status))
      .sort((a, b) => {
        const da = a.display_date || '';
        const db = b.display_date || '';
        if (da !== db) return da < db ? 1 : -1;
        return b.id - a.id;
      });
    res.json({ data });
  } catch (err) {
    handleError(res, err, 'listar las operaciones');
  }
});

/** Alta de operación + versión 1, en una transacción. */
router.post('/operations', async (req, res) => {
  let conn;
  try {
    // La clave del PDF tiene que ser de la carpeta de esta base (la acaba de generar /uploads).
    const { ok, errors, value } = validateOperation(req.body, { folder: getAccountsFolder() });
    if (!ok) return validationError(res, errors);

    const customer = await queryOne('SELECT id, active FROM customers WHERE id = ?', [value.customer_id]);
    if (!customer || !customer.active) {
      return validationError(res, { customer_id: 'El cliente no existe o está dado de baja' });
    }

    // Confirmar que el PDF realmente llegó a S3, que es PDF y cuánto pesa.
    const head = await checkUploadedPdf(value.pdf_key);
    if (head.error) return validationError(res, { pdf_key: head.error });

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [opResult] = await conn.query(
      `INSERT INTO account_operations (customer_id, origin, budget_number, budget_date, channel, total_amount, status, created_by)
       VALUES (?, 'presupuesto', ?, ?, ?, ?, 'pendiente', ?)`,
      [value.customer_id, value.budget_number, value.budget_date, value.channel, value.total_amount, req.user.id]
    );
    await conn.query(
      `INSERT INTO budget_versions (operation_id, version_number, pdf_key, pdf_name, pdf_size, total_amount, uploaded_by)
       VALUES (?, 1, ?, ?, ?, ?, ?)`,
      [opResult.insertId, value.pdf_key, value.pdf_name, head.size, value.total_amount, req.user.id]
    );
    await conn.commit();

    res.status(201).json({ data: await loadOperationRow(opResult.insertId) });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ese PDF ya está asociado a otro presupuesto. Volvé a subirlo.' });
    }
    handleError(res, err, 'guardar el presupuesto');
  } finally {
    if (conn) conn.release();
  }
});

/**
 * Aprobación atómica: el UPDATE condicionado a status='pendiente' es la
 * garantía contra el doble clic y contra dos usuarios aprobando a la vez
 * (solo uno ve affectedRows = 1). Después se marca la última versión como final.
 */
router.post('/operations/:id/approve', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Presupuesto inexistente' });

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [upd] = await conn.query(
      `UPDATE account_operations
          SET status = 'aprobada', approved_at = UTC_TIMESTAMP(), approved_by = ?
        WHERE id = ? AND status = 'pendiente'`,
      [req.user.id, id]
    );

    if (upd.affectedRows === 0) {
      await conn.rollback();
      const current = await queryOne(`${OPERATION_SELECT} WHERE o.id = ?`, [id]);
      if (!current) return res.status(404).json({ error: 'Presupuesto inexistente' });
      const quien = current.approved_by_name ? ` por ${current.approved_by_name}` : '';
      return res.status(409).json({
        error: current.status === 'aprobada' ? `Ya fue aprobado${quien}` : 'Este presupuesto ya no está pendiente',
        data: formatOperation(current),
      });
    }

    const [[{ maxVersion }]] = await conn.query(
      'SELECT MAX(version_number) AS maxVersion FROM budget_versions WHERE operation_id = ?',
      [id]
    );
    await conn.query(
      'UPDATE budget_versions SET is_final = (version_number = ?) WHERE operation_id = ?',
      [maxVersion, id]
    );
    await conn.commit();

    res.json({ data: await loadOperationRow(id) });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    handleError(res, err, 'aprobar el presupuesto');
  } finally {
    if (conn) conn.release();
  }
});

// ---------------------------------------------------------------- cobros (Etapa 2)

/**
 * Corre `fn(conn, op)` en una transacción con la operación bloqueada
 * (`SELECT … FOR UPDATE`) y, antes del commit, recalcula el hito persistido.
 * TODAS las escrituras de facturas y pagos pasan por acá: así dos usuarios que
 * cargan un pago a la vez quedan serializados (el segundo ve el saldo ya
 * reducido) y el estado nunca queda desincronizado del saldo.
 * `fn` puede lanzar HttpError para responder 4xx con rollback.
 */
async function withOperationLock(operationId, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[op]] = await conn.query(
      'SELECT id, customer_id, origin, status FROM account_operations WHERE id = ? FOR UPDATE',
      [operationId]
    );
    if (!op) throw new HttpError(404, { error: 'Operación inexistente' });

    const result = await fn(conn, op);
    await recomputeStatus(conn, op);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

/** Facturas y pagos activos de la operación, leídos dentro de la transacción. */
async function loadActiveCollections(conn, operationId) {
  const [invoices] = await conn.query(
    'SELECT id, amount, invoice_date, due_date FROM account_invoices WHERE operation_id = ? AND voided_at IS NULL',
    [operationId]
  );
  const [payments] = await conn.query(
    'SELECT id, invoice_id, amount_settled FROM account_payments WHERE operation_id = ? AND voided_at IS NULL',
    [operationId]
  );
  return { invoices, payments, ...computeBalance(invoices, payments) };
}

/** Recalcula el hito (aprobada | facturada | pagada) y lo guarda si cambió. */
async function recomputeStatus(conn, op) {
  const { invoices, balanceCents } = await loadActiveCollections(conn, op.id);
  // Una operación todavía pendiente no tiene facturas ni pagos: no se toca.
  if (op.status === 'pendiente' || op.status === 'presupuesto_vencido') return;
  const next = persistedStatusFor({ origin: op.origin, activeInvoices: invoices.length, balanceCents });
  if (next !== op.status) {
    await conn.query('UPDATE account_operations SET status = ? WHERE id = ?', [next, op.id]);
  }
}

/** Vencimiento de una factura según la condición del cliente en este momento. */
async function dueDateFor(conn, customerId, invoiceDate) {
  const [[customer]] = await conn.query('SELECT payment_type, payment_term_days FROM customers WHERE id = ?', [customerId]);
  if (customer?.payment_type === 'plazo' && customer.payment_term_days > 0) {
    return addDays(invoiceDate, customer.payment_term_days);
  }
  return null;
}

async function insertInvoice(conn, operationId, customerId, value, pdfSize, userId) {
  const dueDate = await dueDateFor(conn, customerId, value.invoice_date);
  const [r] = await conn.query(
    `INSERT INTO account_invoices
       (operation_id, invoice_number, remito_number, invoice_date, amount, due_date, pdf_key, pdf_name, pdf_size, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [operationId, value.invoice_number, value.remito_number, value.invoice_date, value.amount, dueDate, value.pdf_key, value.pdf_name, pdfSize, userId]
  );
  return r.insertId;
}

function sendCollectionsError(res, err, contexto) {
  if (err instanceof HttpError) return res.status(err.status).json(err.body);
  if (err?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'Ese PDF ya está asociado a otra factura. Volvé a subirlo.' });
  }
  return handleError(res, err, contexto);
}

const toNumberOrNull = (v) => (v == null ? null : Number(v));

/** Detalle para el panel de cobros: operación + facturas + pagos (con anulados). */
async function loadOperationDetail(id) {
  const operation = await loadOperationRow(id);
  if (!operation) return null;

  const [invoices, payments, cashDiscountPct] = await Promise.all([
    query(
      `SELECT i.id, i.invoice_number, i.remito_number, i.invoice_date, i.amount, i.due_date, i.pdf_name, i.pdf_size,
              i.created_by, cu.full_name AS created_by_name, i.created_at,
              i.voided_at, i.voided_by, vu.full_name AS voided_by_name
         FROM account_invoices i
         LEFT JOIN user_profiles cu ON cu.id = i.created_by COLLATE utf8mb4_unicode_ci
         LEFT JOIN user_profiles vu ON vu.id = i.voided_by COLLATE utf8mb4_unicode_ci
        WHERE i.operation_id = ?
        ORDER BY i.invoice_date, i.id`,
      [id]
    ),
    query(
      `SELECT p.id, p.invoice_id, i.invoice_number, i.remito_number, p.payment_date, p.method, p.amount_settled, p.cash_amount, p.discount_pct, p.discount_amount,
              p.created_by, cu.full_name AS created_by_name, p.created_at,
              p.voided_at, p.voided_by, vu.full_name AS voided_by_name
         FROM account_payments p
         JOIN account_invoices i ON i.id = p.invoice_id
         LEFT JOIN user_profiles cu ON cu.id = p.created_by COLLATE utf8mb4_unicode_ci
         LEFT JOIN user_profiles vu ON vu.id = p.voided_by COLLATE utf8mb4_unicode_ci
        WHERE p.operation_id = ?
        ORDER BY p.payment_date, p.id`,
      [id]
    ),
    getIntSetting('cash_discount_pct', 10),
  ]);

  // Lo pagado y el saldo de cada factura (las anuladas no tienen saldo).
  const balances = invoiceBalances(invoices, payments);
  return {
    operation,
    invoices: invoices.map((i) => {
      const b = balances.get(i.id);
      return {
        ...i,
        amount: Number(i.amount),
        paid_total: b ? fromCents(b.paidCents) : 0,
        balance: b ? fromCents(b.balanceCents) : 0,
        active_payment_count: payments.filter((p) => p.invoice_id === i.id && !p.voided_at).length,
      };
    }),
    payments: payments.map((p) => ({
      ...p,
      amount_settled: Number(p.amount_settled),
      cash_amount: Number(p.cash_amount),
      discount_pct: toNumberOrNull(p.discount_pct),
      discount_amount: Number(p.discount_amount),
    })),
    defaults: { cash_discount_pct: cashDiscountPct },
  };
}

router.get('/operations/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Operación inexistente' });
    const detail = await loadOperationDetail(id);
    if (!detail) return res.status(404).json({ error: 'Operación inexistente' });
    res.json({ data: detail });
  } catch (err) {
    handleError(res, err, 'leer la operación');
  }
});

const INVOICEABLE_STATUSES = ['aprobada', 'facturada', 'pagada'];

/** Adjuntar una factura a una operación aprobada (o ya facturada/pagada). */
router.post('/operations/:id/invoices', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Operación inexistente' });

    const { ok, errors, value } = validateInvoice(req.body, { folder: getAccountsFolder() });
    if (!ok) return validationError(res, errors);

    const pdf = await checkUploadedPdf(value.pdf_key);
    if (pdf.error) return validationError(res, { pdf_key: pdf.error });

    await withOperationLock(id, async (conn, op) => {
      if (!INVOICEABLE_STATUSES.includes(op.status)) {
        throw new HttpError(409, { error: 'El presupuesto tiene que estar aprobado antes de cargar la factura' });
      }
      await insertInvoice(conn, id, op.customer_id, value, pdf.size, req.user.id);
    });

    res.status(201).json({ data: await loadOperationDetail(id) });
  } catch (err) {
    sendCollectionsError(res, err, 'guardar la factura');
  }
});

/** "Nueva factura": crea una operación de origen factura y su primera factura. */
router.post('/invoices', async (req, res) => {
  let conn;
  try {
    const { ok, errors, value } = validateInvoice(req.body, { folder: getAccountsFolder(), requireCustomer: true });
    if (!ok) return validationError(res, errors);

    const customer = await queryOne('SELECT id, active FROM customers WHERE id = ?', [value.customer_id]);
    if (!customer || !customer.active) {
      return validationError(res, { customer_id: 'El cliente no existe o está dado de baja' });
    }

    const pdf = await checkUploadedPdf(value.pdf_key);
    if (pdf.error) return validationError(res, { pdf_key: pdf.error });

    conn = await pool.getConnection();
    await conn.beginTransaction();
    // Sin fecha ni canal de presupuesto; el total de la operación es el de la factura.
    const [opResult] = await conn.query(
      `INSERT INTO account_operations (customer_id, origin, budget_date, channel, total_amount, status, created_by)
       VALUES (?, 'factura', NULL, NULL, ?, 'facturada', ?)`,
      [value.customer_id, value.amount, req.user.id]
    );
    await insertInvoice(conn, opResult.insertId, value.customer_id, value, pdf.size, req.user.id);
    await conn.commit();

    res.status(201).json({ data: await loadOperationRow(opResult.insertId) });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    sendCollectionsError(res, err, 'guardar la factura');
  } finally {
    if (conn) conn.release();
  }
});

/**
 * Anular una factura. Rechazado si es la última activa de una operación de
 * origen factura (primero se carga la correcta) o si lo facturado quedaría por
 * debajo de lo ya cancelado (primero se anulan los pagos que la cubren).
 */
router.post('/invoices/:id/void', async (req, res) => {
  try {
    const invoiceId = parseId(req.params.id);
    if (!invoiceId) return res.status(404).json({ error: 'Factura inexistente' });
    const found = await queryOne('SELECT operation_id FROM account_invoices WHERE id = ?', [invoiceId]);
    if (!found) return res.status(404).json({ error: 'Factura inexistente' });

    await withOperationLock(found.operation_id, async (conn, op) => {
      const [[invoice]] = await conn.query('SELECT id, amount, voided_at FROM account_invoices WHERE id = ?', [invoiceId]);
      if (invoice.voided_at) throw new HttpError(409, { error: 'Esa factura ya estaba anulada' });

      const { invoices, payments } = await loadActiveCollections(conn, op.id);
      if (payments.some((p) => p.invoice_id === invoiceId)) {
        throw new HttpError(409, {
          error: 'No se puede anular una factura que tiene pagos asociados. Anulá primero sus pagos.',
          code: 'INVOICE_HAS_PAYMENTS',
        });
      }
      if (op.origin === 'factura' && invoices.length <= 1) {
        throw new HttpError(409, {
          error: 'Es la única factura de esta operación. Cargá primero la factura correcta y después anulá esta.',
        });
      }
      await conn.query('UPDATE account_invoices SET voided_at = UTC_TIMESTAMP(), voided_by = ? WHERE id = ?', [
        req.user.id,
        invoiceId,
      ]);
    });

    res.json({ data: await loadOperationDetail(found.operation_id) });
  } catch (err) {
    sendCollectionsError(res, err, 'anular la factura');
  }
});

/** Registrar el pago de una factura: no puede superar el saldo de esa factura (con la operación bloqueada). */
router.post('/operations/:id/payments', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Operación inexistente' });

    const defaultDiscountPct = await getIntSetting('cash_discount_pct', 10);
    const { ok, errors, value } = validatePayment(req.body, { defaultDiscountPct });
    if (!ok) return validationError(res, errors);

    await withOperationLock(id, async (conn, op) => {
      const { invoices, payments } = await loadActiveCollections(conn, op.id);
      if (!invoices.length) {
        throw new HttpError(409, { error: 'Cargá primero la factura para poder registrar pagos' });
      }
      if (!invoices.some((i) => i.id === value.invoice_id)) {
        throw new HttpError(409, {
          error: 'Esa factura no está activa en esta operación. Cerrá y volvé a abrir el pago.',
          code: 'INVOICE_NOT_ACTIVE',
        });
      }
      const invoiceBalanceCents = invoiceBalances(invoices, payments).get(value.invoice_id).balanceCents;
      const settleCents = toCents(value.amount_settled);
      if (settleCents > invoiceBalanceCents) {
        throw new HttpError(409, {
          error:
            invoiceBalanceCents > 0
              ? `El pago no puede superar el saldo de la factura (${formatMoney(invoiceBalanceCents)}).`
              : 'Esa factura ya está pagada.',
          code: 'BALANCE_EXCEEDED',
          balance: fromCents(Math.max(invoiceBalanceCents, 0)),
        });
      }

      // El split lo calcula siempre el servidor: amount_settled = cash_amount + discount_amount.
      const { cashCents, discountCents } =
        value.method === 'efectivo' ? cashSplit(settleCents, value.discount_pct) : { cashCents: settleCents, discountCents: 0 };

      await conn.query(
        `INSERT INTO account_payments
           (operation_id, invoice_id, payment_date, method, amount_settled, cash_amount, discount_pct, discount_amount, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          value.invoice_id,
          value.payment_date,
          value.method,
          fromCents(settleCents),
          fromCents(cashCents),
          value.method === 'efectivo' ? value.discount_pct : null,
          fromCents(discountCents),
          req.user.id,
        ]
      );
    });

    res.status(201).json({ data: await loadOperationDetail(id) });
  } catch (err) {
    sendCollectionsError(res, err, 'registrar el pago');
  }
});

/** Anular un pago: siempre permitido si está activo; su importe vuelve al saldo. */
router.post('/payments/:id/void', async (req, res) => {
  try {
    const paymentId = parseId(req.params.id);
    if (!paymentId) return res.status(404).json({ error: 'Pago inexistente' });
    const found = await queryOne('SELECT operation_id FROM account_payments WHERE id = ?', [paymentId]);
    if (!found) return res.status(404).json({ error: 'Pago inexistente' });

    await withOperationLock(found.operation_id, async (conn) => {
      const [upd] = await conn.query(
        'UPDATE account_payments SET voided_at = UTC_TIMESTAMP(), voided_by = ? WHERE id = ? AND voided_at IS NULL',
        [req.user.id, paymentId]
      );
      if (upd.affectedRows === 0) throw new HttpError(409, { error: 'Ese pago ya estaba anulado' });
    });

    res.json({ data: await loadOperationDetail(found.operation_id) });
  } catch (err) {
    sendCollectionsError(res, err, 'anular el pago');
  }
});

// ---------------------------------------------------------------- PDFs

/** URL firmada de 5 minutos; el PDF nunca es público. */
router.get('/versions/:id/pdf', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Versión inexistente' });

    const version = await queryOne('SELECT pdf_key, pdf_name FROM budget_versions WHERE id = ?', [id]);
    if (!version) return res.status(404).json({ error: 'Versión inexistente' });
    // Sin chequear la carpeta: la clave sale de la propia base. Tras un restore con
    // otro nombre los PDFs viejos siguen abriéndose.
    if (!parseAccountsKey(version.pdf_key)) {
      return res.status(500).json({ error: 'La clave guardada del PDF es inválida' });
    }

    res.json(await getPdfViewUrl(version.pdf_key, version.pdf_name));
  } catch (err) {
    handleError(res, err, 'abrir el PDF');
  }
});

/** URL firmada de 5 minutos del PDF de una factura (mismas garantías que los presupuestos). */
router.get('/invoices/:id/pdf', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Factura inexistente' });

    const invoice = await queryOne('SELECT pdf_key, pdf_name FROM account_invoices WHERE id = ?', [id]);
    if (!invoice) return res.status(404).json({ error: 'Factura inexistente' });
    if (!parseAccountsKey(invoice.pdf_key, undefined, 'facturas')) {
      return res.status(500).json({ error: 'La clave guardada del PDF es inválida' });
    }

    res.json(await getPdfViewUrl(invoice.pdf_key, invoice.pdf_name));
  } catch (err) {
    handleError(res, err, 'abrir el PDF');
  }
});

// ---------------------------------------------------------------- envío por mail

/** Si el servidor tiene SMTP configurado (el botón de mail se deshabilita si no). */
router.get('/send/status', (req, res) => {
  res.json({ data: { mail_configured: isMailConfigured() } });
});

const BUSINESS_NAME = 'Ferretería Demo';

/** Nombre del adjunto: "Presupuesto 00000773.pdf" (sin caracteres raros). */
function attachmentName(label, number) {
  const safe = String(number || '').replace(/[^\w.\- ]+/g, '_').slice(0, 60);
  return `${label}${safe ? ` ${safe}` : ''}.pdf`;
}

/** Documento a enviar con su PDF y el cliente, o un HttpError. */
async function loadSendableDocument(document, id) {
  if (document === 'presupuesto') {
    const row = await queryOne(
      `SELECT v.pdf_key, o.budget_number AS number, o.total_amount AS amount, c.name AS customer_name
         FROM budget_versions v
         JOIN account_operations o ON o.id = v.operation_id
         JOIN customers c ON c.id = o.customer_id
        WHERE v.id = ?`,
      [id]
    );
    if (!row) throw new HttpError(404, { error: 'Presupuesto inexistente' });
    if (!parseAccountsKey(row.pdf_key)) throw new HttpError(500, { error: 'La clave guardada del PDF es inválida' });
    return { ...row, label: 'Presupuesto' };
  }
  const row = await queryOne(
    `SELECT i.pdf_key, i.invoice_number AS number, i.remito_number, i.amount, i.voided_at, c.name AS customer_name
       FROM account_invoices i
       JOIN account_operations o ON o.id = i.operation_id
       JOIN customers c ON c.id = o.customer_id
      WHERE i.id = ?`,
    [id]
  );
  if (!row) throw new HttpError(404, { error: 'Factura inexistente' });
  if (row.voided_at) throw new HttpError(400, { error: 'La factura está anulada: no se puede enviar' });
  if (!parseAccountsKey(row.pdf_key, undefined, 'facturas')) {
    throw new HttpError(500, { error: 'La clave guardada del PDF es inválida' });
  }
  return { ...row, label: 'Factura' };
}

/** Manda por mail el PDF de un presupuesto o una factura, adjunto. */
router.post('/send/mail', async (req, res) => {
  try {
    const { errors, value } = validateSendMail(req.body);
    if (Object.keys(errors).length) return validationError(res, errors);
    if (!isMailConfigured()) {
      return res.status(503).json({ error: 'El envío de mails no está configurado en el servidor', code: 'MAIL_NOT_CONFIGURED' });
    }

    const doc = await loadSendableDocument(value.document, value.id);
    const content = await getPdfBuffer(doc.pdf_key);
    const title = `${doc.label}${doc.number ? ` Nº ${doc.number}` : ''}`;
    const text =
      value.message ||
      `Hola ${doc.customer_name}, te enviamos ${doc.label === 'Factura' ? 'la factura' : 'el presupuesto'}` +
        `${doc.number ? ` Nº ${doc.number}` : ''}${doc.amount != null ? ` por ${formatMoney(toCents(doc.amount))}` : ''}.` +
        ` Va adjunto en PDF.

Saludos,
${BUSINESS_NAME}`;

    try {
      await sendMail({
        to: value.to.join(', '),
        subject: `${title} - ${BUSINESS_NAME}`,
        text,
        attachments: [{ filename: attachmentName(doc.label, doc.number), content, contentType: PDF_CONTENT_TYPE }],
      });
    } catch (err) {
      if (err instanceof MailConfigError) throw err;
      console.error('Cuentas: falló el envío SMTP:', err);
      return res.status(502).json({ error: `No se pudo enviar el mail${err?.response ? `: ${String(err.response).slice(0, 200)}` : ''}` });
    }
    res.json({ data: { sent_to: value.to } });
  } catch (err) {
    if (err instanceof HttpError) return res.status(err.status).json(err.body);
    if (err instanceof MailConfigError) return res.status(503).json({ error: err.message, code: 'MAIL_NOT_CONFIGURED' });
    handleError(res, err, 'enviar el mail');
  }
});

// ---------------------------------------------------------------- configuración

router.get('/settings', async (req, res) => {
  try {
    const rows = await query(
      `SELECT s.setting_key, s.int_value, s.updated_by, u.full_name AS updated_by_name, s.updated_at
         FROM account_settings s
         LEFT JOIN user_profiles u ON u.id = s.updated_by COLLATE utf8mb4_unicode_ci
        ORDER BY s.setting_key`
    );
    res.json({ data: rows });
  } catch (err) {
    handleError(res, err, 'leer la configuración');
  }
});

router.put('/settings/:key', requireRole('admin'), async (req, res) => {
  try {
    const { ok, errors, value } = validateSetting(req.params.key, req.body);
    if (!ok) {
      if (errors.key) return res.status(404).json({ error: errors.key });
      return validationError(res, errors);
    }

    const result = await query(
      'UPDATE account_settings SET int_value = ?, updated_by = ?, updated_at = NOW() WHERE setting_key = ?',
      [value, req.user.id, req.params.key]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Configuración desconocida' });

    const row = await queryOne('SELECT * FROM account_settings WHERE setting_key = ?', [req.params.key]);
    res.json({ data: row });
  } catch (err) {
    handleError(res, err, 'guardar la configuración');
  }
});

export default router;
