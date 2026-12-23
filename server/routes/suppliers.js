import { Router } from 'express';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

/** Normaliza fecha a YYYY-MM-DD para MySQL DATE (acepta ISO, Date, etc.) */
function toMySQLDate(val) {
  if (val == null || val === '') return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/** Las notas de crédito se cargan con el monto en negativo. */
const invoiceType = (net) => (parseFloat(net) < 0 ? 'credit_note' : 'invoice');

/** Indica si el estado de pago es "Pagado" (case-insensitive, ignora espacios) */
function isPaidStatus(s) {
  return s != null && String(s).toLowerCase().trim() === 'pagado';
}

router.get('/', authMiddleware, async (req, res) => {
  try {
    const rows = await query('SELECT * FROM suppliers WHERE active = 1 ORDER BY name');
    const counts = await query('SELECT supplier_id, COUNT(*) as n FROM supplier_invoices GROUP BY supplier_id');
    const countMap = Object.fromEntries((counts || []).map(c => [c.supplier_id, Number(c.n) || 0]));
    const formatted = rows.map(r => ({ ...r, invoice_count: countMap[r.id] ?? 0 }));
    res.json({ data: formatted, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const b = req.body;
    const result = await query(
      `INSERT INTO suppliers (name, cuit, cbu, address, contact_info, payment_term_days, discount)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        (b.name || '').trim(), b.cuit || null, b.cbu || null, b.address || null,
        JSON.stringify(b.contact_info || {}),
        b.payment_term_days ?? 0, b.discount ?? 0
      ]
    );
    const row = await queryOne('SELECT * FROM suppliers WHERE id = ?', [result.insertId]);
    res.status(201).json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const countRows = await query(
      'SELECT COUNT(*) as n FROM supplier_invoices WHERE supplier_id = ?',
      [req.params.id]
    );
    const invoiceCount = Number(countRows[0]?.n ?? 0);
    if (invoiceCount > 0) {
      return res.status(400).json({
        data: null,
        error: `No se puede eliminar: el proveedor tiene ${invoiceCount} factura(s) asociada(s). Eliminá las facturas primero.`
      });
    }
    await query('DELETE FROM suppliers WHERE id = ?', [req.params.id]);
    res.json({ data: {}, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const b = req.body;
    await query(
      `UPDATE suppliers SET name=?, cuit=?, cbu=?, address=?, contact_info=?, payment_term_days=?, discount=?
       WHERE id = ?`,
      [
        (b.name || '').trim(), b.cuit || null, b.cbu || null, b.address || null,
        JSON.stringify(b.contact_info || {}), b.payment_term_days ?? 0, b.discount ?? 0,
        req.params.id
      ]
    );
    const row = await queryOne('SELECT * FROM suppliers WHERE id = ?', [req.params.id]);
    res.json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

// Invoices
router.get('/invoices', authMiddleware, async (req, res) => {
  try {
    let sql = `SELECT si.*, s.id as s_id, s.name as s_name, s.payment_term_days, s.cuit, s.cbu, s.address, s.contact_info
               FROM supplier_invoices si JOIN suppliers s ON si.supplier_id = s.id WHERE 1=1`;
    const params = [];
    if (req.query.supplierId) { sql += ' AND si.supplier_id = ?'; params.push(req.query.supplierId); }
    if (req.query.invoiceType) { sql += ' AND si.invoice_type = ?'; params.push(req.query.invoiceType); }
    if (req.query.startDate) { sql += ' AND si.invoice_date >= ?'; params.push(req.query.startDate); }
    if (req.query.endDate) { sql += ' AND si.invoice_date <= ?'; params.push(req.query.endDate); }
    if (req.query.month && req.query.year) {
      sql += ' AND MONTH(si.invoice_date) = ? AND YEAR(si.invoice_date) = ?';
      params.push(req.query.month, req.query.year);
    }
    sql += ' ORDER BY si.created_at DESC';
    if (req.query.limit) { sql += ' LIMIT ?'; params.push(parseInt(req.query.limit)); }
    const rows = await query(sql, params);
    const formatted = rows.map(r => ({
      ...r,
      suppliers: { id: r.s_id, name: r.s_name, payment_term_days: r.payment_term_days, cuit: r.cuit, cbu: r.cbu, address: r.address, contact_info: r.contact_info }
    }));
    res.json({ data: formatted, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.get('/invoices/monthly/:year/:month', authMiddleware, async (req, res) => {
  try {
    const { year, month } = req.params;
    const rows = await query(
      `SELECT si.*, s.name as s_name FROM supplier_invoices si
       JOIN suppliers s ON si.supplier_id = s.id
       WHERE si.invoice_date >= ? AND si.invoice_date <= ?
       ORDER BY si.invoice_date DESC`,
      [`${year}-${String(month).padStart(2, '0')}-01`, `${year}-${String(month).padStart(2, '0')}-31`]
    );
    res.json({ data: rows.map(r => ({ ...r, suppliers: { name: r.s_name } })), error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.get('/invoices/all-monthly', authMiddleware, async (req, res) => {
  try {
    const rows = await query(
      `SELECT si.*, s.name as s_name FROM supplier_invoices si
       JOIN suppliers s ON si.supplier_id = s.id
       ORDER BY si.invoice_date DESC`
    );
    res.json({ data: rows.map(r => ({ ...r, suppliers: { name: r.s_name } })), error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.post('/invoices', authMiddleware, async (req, res) => {
  try {
    const b = req.body;
    const net = parseFloat(b.net_amount) || 0;
    const invoiceDate = toMySQLDate(b.invoice_date);
    const paymentDate = isPaidStatus(b.payment_status) ? toMySQLDate(b.payment_date) : null;
    const result = await query(
      `INSERT INTO supplier_invoices (supplier_id, invoice_number, invoice_date, net_amount,
       iva_percentage, iva_amount, apply_gross_income, gross_income_percentage, discount, other_charges, notes,
       import_batch_id, invoice_type, payment_status, payment_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.supplier_id, b.invoice_number, invoiceDate, net,
        b.iva_percentage || 0, b.iva_amount || 0, b.apply_gross_income ? 1 : 0, b.gross_income_percentage || 4,
        b.discount || 0, b.other_charges || 0, b.notes || null, b.import_batch_id || null,
        invoiceType(net), b.payment_status || 'A pagar', paymentDate
      ]
    );
    const row = await queryOne(
      `SELECT si.*, s.id as s_id, s.name as s_name, s.payment_term_days, s.cuit, s.cbu, s.address, s.contact_info
       FROM supplier_invoices si JOIN suppliers s ON si.supplier_id = s.id WHERE si.id = ?`,
      [result.insertId]
    );
    res.status(201).json({ data: { ...row, suppliers: { id: row.s_id, name: row.s_name, payment_term_days: row.payment_term_days, cuit: row.cuit, cbu: row.cbu, address: row.address, contact_info: row.contact_info } }, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.put('/invoices/:id', authMiddleware, async (req, res) => {
  try {
    const b = req.body;
    const net = parseFloat(b.net_amount) || 0;
    const invoiceDate = toMySQLDate(b.invoice_date);
    const paymentDate = isPaidStatus(b.payment_status) ? toMySQLDate(b.payment_date) : null;
    await query(
      `UPDATE supplier_invoices SET supplier_id=?, invoice_number=?, invoice_date=?, net_amount=?,
       iva_percentage=?, iva_amount=?, apply_gross_income=?, gross_income_percentage=?, discount=?, other_charges=?, notes=?,
       invoice_type=?, payment_status=?, payment_date=? WHERE id = ?`,
      [
        b.supplier_id, b.invoice_number, invoiceDate, net,
        b.iva_percentage || 0, b.iva_amount || 0, b.apply_gross_income ? 1 : 0, b.gross_income_percentage || 4,
        b.discount || 0, b.other_charges || 0, b.notes || null,
        invoiceType(net), b.payment_status || 'A pagar', paymentDate,
        req.params.id
      ]
    );
    const row = await queryOne(
      `SELECT si.*, s.id as s_id, s.name as s_name, s.payment_term_days, s.cuit, s.cbu, s.address, s.contact_info
       FROM supplier_invoices si JOIN suppliers s ON si.supplier_id = s.id WHERE si.id = ?`,
      [req.params.id]
    );
    res.json({ data: { ...row, suppliers: { id: row.s_id, name: row.s_name, payment_term_days: row.payment_term_days, cuit: row.cuit, cbu: row.cbu, address: row.address, contact_info: row.contact_info } }, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.delete('/invoices/:id', authMiddleware, async (req, res) => {
  try {
    const result = await query('DELETE FROM supplier_invoices WHERE id = ?', [req.params.id]);
    res.json({ data: result?.affectedRows ? {} : null, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.post('/invoices/bulk', authMiddleware, async (req, res) => {
  try {
    const { invoices, batchId } = req.body;
    const values = invoices.map(inv => [
      inv.supplier_id, inv.invoice_number, toMySQLDate(inv.invoice_date), inv.net_amount || 0,
      inv.iva_percentage || 0, inv.iva_amount || 0, inv.apply_gross_income ? 1 : 0, inv.gross_income_percentage || 4,
      inv.discount || 0, inv.other_charges || 0, inv.notes || null, batchId || null,
      invoiceType(inv.net_amount), inv.payment_status || 'A pagar',
      isPaidStatus(inv.payment_status) ? toMySQLDate(inv.payment_date) : null
    ]);
    if (values.length === 0) return res.json({ data: [], error: null });
    const placeholders = values.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(',');
    await query(
      `INSERT INTO supplier_invoices (supplier_id, invoice_number, invoice_date, net_amount, iva_percentage, iva_amount, apply_gross_income, gross_income_percentage, discount, other_charges, notes, import_batch_id, invoice_type, payment_status, payment_date) VALUES ${placeholders}`,
      values.flat()
    );
    const inserted = await query('SELECT * FROM supplier_invoices ORDER BY id DESC LIMIT ?', [values.length]);
    res.json({ data: inserted.reverse(), error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.get('/find-or-create', authMiddleware, async (req, res) => {
  try {
    const name = (req.query.name || '').trim();
    let row = await queryOne('SELECT * FROM suppliers WHERE LOWER(name) = LOWER(?) AND active = 1 LIMIT 1', [name]);
    if (!row) {
      const result = await query('INSERT INTO suppliers (name, active) VALUES (?, 1)', [name]);
      row = await queryOne('SELECT * FROM suppliers WHERE id = ?', [result.insertId]);
    }
    res.json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.get('/check-duplicate', authMiddleware, async (req, res) => {
  try {
    const { supplierId, invoiceNumber, invoiceDate } = req.query;
    const row = await queryOne(
      'SELECT * FROM supplier_invoices WHERE supplier_id = ? AND invoice_number = ? AND invoice_date = ? LIMIT 1',
      [supplierId, invoiceNumber, invoiceDate]
    );
    res.json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

export default router;
