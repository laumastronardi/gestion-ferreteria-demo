import { Router } from 'express';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';
import { calcReceiptTotalPaid } from '../services/receipts/total.js';

const router = Router();

// Solo admin: el rol empleado opera compras, nada de esto.
// Ocultarlo en la UI no alcanza; la API tiene que negarlo.
router.use(authMiddleware, requireRole('admin'));
const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

router.get('/employee/:employeeId', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const rows = await query(
      `SELECT sr.*, e.name as employee_name FROM salary_receipts sr
       JOIN employees e ON sr.employee_id = e.id
       WHERE sr.employee_id = ? ORDER BY sr.year DESC, sr.created_at DESC LIMIT ?`,
      [req.params.employeeId, limit]
    );
    const formatted = rows.map(r => ({ ...r, employees: r.employee_name ? { name: r.employee_name } : null }));
    res.json(formatted);
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/one/:employeeId/:month/:year', async (req, res) => {
  try {
    const { employeeId, month, year } = req.params;
    const row = await queryOne(
      `SELECT sr.*, e.name as employee_name FROM salary_receipts sr
       JOIN employees e ON sr.employee_id = e.id
       WHERE sr.employee_id = ? AND sr.month = ? AND sr.year = ?`,
      [employeeId, month, year]
    );
    if (!row) return res.status(404).json({ error: 'No encontrado' });
    res.json({ ...row, employees: row.employee_name ? { name: row.employee_name } : null });
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 0;
    const pageSize = parseInt(req.query.pageSize) || 20;
    const { employeeId, year, month } = req.query;
    let sql = `SELECT sr.*, e.name as employee_name FROM salary_receipts sr JOIN employees e ON sr.employee_id = e.id WHERE 1=1`;
    const params = [];
    if (employeeId) { sql += ' AND sr.employee_id = ?'; params.push(employeeId); }
    if (year) { sql += ' AND sr.year = ?'; params.push(year); }
    if (month) { sql += ' AND sr.month = ?'; params.push(month); }
    sql += ' ORDER BY sr.year DESC, sr.created_at DESC LIMIT ? OFFSET ?';
    params.push(pageSize, page * pageSize);

    const countParams = [];
    let countSql = 'SELECT COUNT(*) as total FROM salary_receipts sr WHERE 1=1';
    if (employeeId) { countSql += ' AND sr.employee_id = ?'; countParams.push(employeeId); }
    if (year) { countSql += ' AND sr.year = ?'; countParams.push(year); }
    if (month) { countSql += ' AND sr.month = ?'; countParams.push(month); }
    const [rows, countResult] = await Promise.all([
      query(sql, params),
      query(countSql, countParams)
    ]);
    const totalCount = countResult[0]?.total || 0;
    const receipts = rows.map(r => ({ ...r, employees: { name: r.employee_name } }));
    res.json({ receipts, totalCount, totalPages: Math.ceil(totalCount / pageSize) });
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/stats', async (req, res) => {
  try {
    const [row] = await query(
      `SELECT SUM(hours_worked) as month_basic_hours, SUM(overtime_hours) as month_overtime_hours,
       SUM((hours_worked * base_hourly_rate) + (overtime_hours * overtime_hourly_rate) - COALESCE(advances, 0)) as month_total_paid,
       COUNT(*) as receipts_count, MAX(CONCAT(year, '-', LPAD(month, 2, '0'))) as last_month
       FROM salary_receipts ORDER BY year DESC, month DESC LIMIT 1`
    );
    const lastMonth = row?.last_month ? `${row.last_month.split('-')[1]}/${row.last_month.split('-')[0]}` : 'Sin datos';
    res.json({
      last_month_basic_hours: row?.month_basic_hours || 0,
      last_month_overtime_hours: row?.month_overtime_hours || 0,
      last_month_total_paid: row?.month_total_paid || 0,
      last_month_name: lastMonth,
      receipts_count: row?.receipts_count || 0
    });
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/stats/:month/:year', async (req, res) => {
  try {
    const { month, year } = req.params;
    const rows = await query(
      `SELECT hours_worked, overtime_hours, sunday_hours, holiday_hours, base_hourly_rate, overtime_hourly_rate, advances, expenses
       FROM salary_receipts WHERE month = ? AND year = ?`,
      [month, year]
    );
    const totals = rows.reduce((acc, r) => {
      acc.basic_hours += parseFloat(r.hours_worked || 0);
      acc.overtime_hours += parseFloat(r.overtime_hours || 0);
      acc.total_paid += calcReceiptTotalPaid(r);
      return acc;
    }, { basic_hours: 0, overtime_hours: 0, total_paid: 0 });
    const monthName = MONTH_NAMES[parseInt(month, 10) - 1] || month;
    res.json({
      month_basic_hours: totals.basic_hours,
      month_overtime_hours: totals.overtime_hours,
      month_total_paid: totals.total_paid,
      month_name: `${monthName} ${year}`,
      receipts_count: rows.length
    });
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/by-year', async (req, res) => {
  try {
    const rows = await query(
      `SELECT year, month, employee_id, hours_worked, overtime_hours, sunday_hours, holiday_hours,
       base_hourly_rate, overtime_hourly_rate, advances, expenses FROM salary_receipts ORDER BY year DESC`
    );
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
});

router.post('/check', async (req, res) => {
  try {
    const { employeeId, month, year, excludeReceiptId } = req.body;
    let sql = 'SELECT id FROM salary_receipts WHERE employee_id = ? AND month = ? AND year = ?';
    const params = [employeeId, month, year];
    if (excludeReceiptId) { sql += ' AND id != ?'; params.push(excludeReceiptId); }
    const rows = await query(sql, params);
    res.json({ exists: rows.length > 0 });
  } catch (err) {
    sendError(res, err);
  }
});

router.post('/', async (req, res) => {
  try {
    const body = req.body;
    const result = await query(
      `INSERT INTO salary_receipts (employee_id, month, year, hours_worked, overtime_hours, sunday_hours, holiday_hours,
       base_hourly_rate, overtime_hourly_rate, advances, comments, expenses)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        body.employee_id, body.month, body.year,
        body.hours_worked || 0, body.overtime_hours || 0, body.sunday_hours || 0, body.holiday_hours || 0,
        body.base_hourly_rate || 0, body.overtime_hourly_rate || 0,
        body.advances || 0, body.comments || null,
        JSON.stringify(body.expenses || [])
      ]
    );
    const row = await queryOne('SELECT * FROM salary_receipts WHERE id = ?', [result.insertId]);
    res.status(201).json(row);
  } catch (err) {
    sendError(res, err);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const body = req.body;
    await query(
      `UPDATE salary_receipts SET employee_id=?, month=?, year=?, hours_worked=?, overtime_hours=?, sunday_hours=?, holiday_hours=?,
       base_hourly_rate=?, overtime_hourly_rate=?, advances=?, comments=?, expenses=? WHERE id = ?`,
      [
        body.employee_id, body.month, body.year,
        body.hours_worked || 0, body.overtime_hours || 0, body.sunday_hours || 0, body.holiday_hours || 0,
        body.base_hourly_rate || 0, body.overtime_hourly_rate || 0,
        body.advances || 0, body.comments || null,
        JSON.stringify(body.expenses || []),
        req.params.id
      ]
    );
    const row = await queryOne('SELECT * FROM salary_receipts WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'No encontrado' });
    res.json(row);
  } catch (err) {
    sendError(res, err);
  }
});

router.put('/by-employee/:employeeId/:month/:year', async (req, res) => {
  try {
    const { employeeId, month, year } = req.params;
    const body = req.body;
    await query(
      `UPDATE salary_receipts SET hours_worked=?, overtime_hours=?, sunday_hours=?, holiday_hours=?,
       base_hourly_rate=?, overtime_hourly_rate=?, advances=?, comments=?, expenses=? 
       WHERE employee_id=? AND month=? AND year=?`,
      [
        body.hours_worked || 0, body.overtime_hours || 0, body.sunday_hours || 0, body.holiday_hours || 0,
        body.base_hourly_rate || 0, body.overtime_hourly_rate || 0,
        body.advances || 0, body.comments || null, JSON.stringify(body.expenses || []),
        employeeId, month, year
      ]
    );
    const row = await queryOne('SELECT * FROM salary_receipts WHERE employee_id=? AND month=? AND year=?', [employeeId, month, year]);
    if (!row) return res.status(404).json({ error: 'No encontrado' });
    res.json(row);
  } catch (err) {
    sendError(res, err);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM salary_receipts WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/search', async (req, res) => {
  try {
    const term = req.query.q || '';
    const limit = parseInt(req.query.limit) || 50;
    const rows = await query(
      `SELECT sr.*, e.name as employee_name FROM salary_receipts sr
       JOIN employees e ON sr.employee_id = e.id
       WHERE sr.comments LIKE ? OR e.name LIKE ? ORDER BY sr.created_at DESC LIMIT ?`,
      [`%${term}%`, `%${term}%`, limit]
    );
    res.json(rows.map(r => ({ ...r, employees: { name: r.employee_name } })));
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
