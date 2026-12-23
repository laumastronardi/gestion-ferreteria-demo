import { Router } from 'express';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

// Solo admin: el rol empleado opera compras y cuentas corrientes, nada de esto.
// Ocultarlo en la UI no alcanza; la API tiene que negarlo.
router.use(authMiddleware, requireRole('admin'));

router.get('/', async (req, res) => {
  try {
    let sql = 'SELECT * FROM daily_sales WHERE 1=1';
    const params = [];
    if (req.query.startDate) { sql += ' AND date >= ?'; params.push(req.query.startDate); }
    if (req.query.endDate) { sql += ' AND date <= ?'; params.push(req.query.endDate); }
    if (req.query.paymentMethod) { sql += ' AND payment_method = ?'; params.push(req.query.paymentMethod); }
    sql += ' ORDER BY date DESC';
    const rows = await query(sql, params);
    res.json({ data: rows, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.get('/stats', async (req, res) => {
  try {
    let sql = 'SELECT date, SUM(amount) as total, COUNT(*) as count FROM daily_sales WHERE 1=1';
    const params = [];
    if (req.query.startDate) { sql += ' AND date >= ?'; params.push(req.query.startDate); }
    if (req.query.endDate) { sql += ' AND date <= ?'; params.push(req.query.endDate); }
    sql += ' GROUP BY date ORDER BY date DESC';
    const rows = await query(sql, params);
    res.json({ data: rows, error: null });
  } catch (err) {
    sendError(res, err, { data: [] });
  }
});

router.post('/', async (req, res) => {
  try {
    const { date, amount, payment_method, card_type } = req.body;
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < 0) {
      return res.status(400).json({ data: null, error: 'Monto inválido' });
    }
    const result = await query(
      'INSERT INTO daily_sales (date, amount, payment_method, card_type) VALUES (?, ?, ?, ?)',
      [date, amt, payment_method, card_type || null]
    );
    const row = await queryOne('SELECT * FROM daily_sales WHERE id = ?', [result.insertId]);
    res.status(201).json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.post('/bulk', async (req, res) => {
  try {
    const sales = Array.isArray(req.body) ? req.body : [];
    const values = sales.map(s => {
      const amt = parseFloat(s.amount);
      return [s.date, isNaN(amt) ? 0 : amt, s.payment_method || 'efectivo', s.card_type || null];
    });
    if (values.length === 0) return res.json({ data: [], error: null, success: true, count: 0 });
    const placeholders = values.map(() => '(?, ?, ?, ?)').join(', ');
    const flat = values.flat();
    await query(`INSERT INTO daily_sales (date, amount, payment_method, card_type) VALUES ${placeholders}`, flat);
    const inserted = await query('SELECT * FROM daily_sales ORDER BY id DESC LIMIT ?', [values.length]);
    res.json({ data: inserted.reverse(), error: null, success: true, count: inserted.length });
  } catch (err) {
    sendError(res, err, { data: null, success: false, count: 0 });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { date, amount, payment_method, card_type } = req.body;
    await query(
      'UPDATE daily_sales SET date=?, amount=?, payment_method=?, card_type=? WHERE id=?',
      [date, parseFloat(amount), payment_method, card_type || null, req.params.id]
    );
    const row = await queryOne('SELECT * FROM daily_sales WHERE id = ?', [req.params.id]);
    res.json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM daily_sales WHERE id = ?', [req.params.id]);
    res.json({ error: null });
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/check-duplicate', async (req, res) => {
  try {
    const { date, amount, payment_method } = req.query;
    const row = await queryOne(
      'SELECT id FROM daily_sales WHERE date=? AND amount=? AND payment_method=? LIMIT 1',
      [date, parseFloat(amount), payment_method]
    );
    res.json({ exists: !!row, existingSale: row });
  } catch (err) {
    console.error(err);
    res.status(500).json({ exists: false, existingSale: null });
  }
});

export default router;
