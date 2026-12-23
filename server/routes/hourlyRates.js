import { Router } from 'express';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

// Solo admin: el rol empleado opera compras, nada de esto.
// Ocultarlo en la UI no alcanza; la API tiene que negarlo.
router.use(authMiddleware, requireRole('admin'));

router.get('/employee/:employeeId', async (req, res) => {
  try {
    const rows = await query(
      `SELECT * FROM hourly_rates WHERE employee_id = ?
       ORDER BY effective_from_year DESC, effective_from_month DESC`,
      [req.params.employeeId]
    );
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/effective/:employeeId/:month/:year', async (req, res) => {
  try {
    const { employeeId, month, year } = req.params;
    const row = await queryOne(
      `SELECT base_hourly_rate, overtime_hourly_rate FROM hourly_rates
       WHERE employee_id = ? AND effective_from_year <= ? 
       AND (effective_from_year < ? OR effective_from_month <= ?)
       ORDER BY effective_from_year DESC, effective_from_month DESC LIMIT 1`,
      [employeeId, year, year, month]
    );
    const rate = row || { base_hourly_rate: 0, overtime_hourly_rate: 0 };
    res.json({
      base_rate: rate.base_hourly_rate,
      overtime_rate: rate.overtime_hourly_rate,
      base_hourly_rate: rate.base_hourly_rate,
      overtime_hourly_rate: rate.overtime_hourly_rate
    });
  } catch (err) {
    sendError(res, err);
  }
});

router.post('/', async (req, res) => {
  try {
    const { employee_id, base_hourly_rate, overtime_hourly_rate, effective_from_month, effective_from_year } = req.body;
    const result = await query(
      `INSERT INTO hourly_rates (employee_id, base_hourly_rate, overtime_hourly_rate, effective_from_month, effective_from_year)
       VALUES (?, ?, ?, ?, ?)`,
      [employee_id, base_hourly_rate || 0, overtime_hourly_rate || 0, effective_from_month, effective_from_year]
    );
    const row = await queryOne('SELECT * FROM hourly_rates WHERE id = ?', [result.insertId]);
    res.status(201).json(row);
  } catch (err) {
    sendError(res, err);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { base_hourly_rate, overtime_hourly_rate, effective_from_month, effective_from_year } = req.body;
    await query(
      `UPDATE hourly_rates SET base_hourly_rate = ?, overtime_hourly_rate = ?, 
       effective_from_month = ?, effective_from_year = ? WHERE id = ?`,
      [base_hourly_rate, overtime_hourly_rate, effective_from_month, effective_from_year, id]
    );
    const row = await queryOne('SELECT * FROM hourly_rates WHERE id = ?', [id]);
    if (!row) return res.status(404).json({ error: 'No encontrado' });
    res.json(row);
  } catch (err) {
    sendError(res, err);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM hourly_rates WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
