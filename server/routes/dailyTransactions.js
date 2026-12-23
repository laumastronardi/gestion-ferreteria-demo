import { Router } from 'express';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

// Solo admin: el rol empleado opera compras, nada de esto.
// Ocultarlo en la UI no alcanza; la API tiene que negarlo.
router.use(authMiddleware, requireRole('admin'));

router.get('/', async (req, res) => {
  try {
    let sql = 'SELECT * FROM daily_transactions WHERE 1=1';
    const params = [];
    if (req.query.startDate) { sql += ' AND date >= ?'; params.push(req.query.startDate); }
    if (req.query.endDate) { sql += ' AND date <= ?'; params.push(req.query.endDate); }
    if (req.query.subcategory) { sql += ' AND subcategory = ?'; params.push(req.query.subcategory); }
    sql += ' ORDER BY date DESC, created_at DESC';
    const rows = await query(sql, params);
    res.json({ data: rows, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.get('/day/:date', async (req, res) => {
  try {
    const rows = await query(
      'SELECT * FROM daily_transactions WHERE date = ? ORDER BY created_at DESC',
      [req.params.date]
    );
    res.json({ data: rows, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.get('/month/:month/:year', async (req, res) => {
  try {
    const { month, year } = req.params;
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const rows = await query(
      'SELECT * FROM daily_transactions WHERE date >= ? AND date <= ? ORDER BY date DESC, created_at DESC',
      [startDate, endDate]
    );
    res.json({ data: rows, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.get('/monthly-summary/:month/:year', async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM monthly_summaries WHERE month = ? AND year = ? LIMIT 1',
      [req.params.month, req.params.year]
    );
    res.json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.get('/monthly-summaries', async (req, res) => {
  try {
    const rows = await query(
      'SELECT * FROM monthly_summaries ORDER BY year DESC, month DESC'
    );
    res.json({ data: rows, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.post('/', async (req, res) => {
  try {
    const b = req.body;
    const result = await query(
      `INSERT INTO daily_transactions (date, type, category, subcategory, amount, description, reference_number, card_type, card_method)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [b.date, b.type, b.category, b.subcategory || null, parseFloat(b.amount), b.description || null, b.reference_number || null, b.card_type || null, b.card_method || null]
    );
    const row = await queryOne('SELECT * FROM daily_transactions WHERE id = ?', [result.insertId]);
    res.status(201).json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const b = req.body;
    await query(
      `UPDATE daily_transactions SET date=?, type=?, category=?, subcategory=?, amount=?, description=?, reference_number=?, card_type=?, card_method=?
       WHERE id = ?`,
      [b.date, b.type, b.category, b.subcategory || null, parseFloat(b.amount), b.description || null, b.reference_number || null, b.card_type || null, b.card_method || null, req.params.id]
    );
    const row = await queryOne('SELECT * FROM daily_transactions WHERE id = ?', [req.params.id]);
    res.json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM daily_transactions WHERE id = ?', [req.params.id]);
    res.json({ data: null, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.post('/recalculate-monthly/:month/:year', async (req, res) => {
  try {
    const { month, year } = req.params;
    const [income] = await query(
      `SELECT COALESCE(SUM(amount), 0) as total FROM daily_transactions WHERE type = 'income' AND MONTH(date) = ? AND YEAR(date) = ?`,
      [month, year]
    );
    const [expenses] = await query(
      `SELECT COALESCE(SUM(amount), 0) as total FROM daily_transactions WHERE type = 'expense' AND MONTH(date) = ? AND YEAR(date) = ?`,
      [month, year]
    );
    await query(
      `INSERT INTO monthly_summaries (month, year, total_income, total_expenses) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE total_income = VALUES(total_income), total_expenses = VALUES(total_expenses)`,
      [month, year, income[0]?.total || 0, expenses[0]?.total || 0]
    );
    res.json({ success: true, error: null });
  } catch (err) {
    sendError(res, err, { success: false });
  }
});

export default router;
