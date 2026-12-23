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
    const rows = await query('SELECT * FROM employees ORDER BY name');
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, role } = req.body;
    const result = await query(
      'INSERT INTO employees (name, role) VALUES (?, ?)',
      [name || '', role || null]
    );
    const row = await queryOne('SELECT * FROM employees WHERE id = ?', [result.insertId]);
    res.status(201).json(row);
  } catch (err) {
    sendError(res, err);
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, role } = req.body;
    await query('UPDATE employees SET name = ?, role = ? WHERE id = ?', [name, role, id]);
    const row = await queryOne('SELECT * FROM employees WHERE id = ?', [id]);
    if (!row) return res.status(404).json({ error: 'No encontrado' });
    res.json(row);
  } catch (err) {
    sendError(res, err);
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await query('DELETE FROM employees WHERE id = ?', [id]);
    res.status(204).send();
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
