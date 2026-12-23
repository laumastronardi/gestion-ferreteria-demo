import { Router } from 'express';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

// Solo admin: el rol empleado opera compras, nada de esto.
// Ocultarlo en la UI no alcanza; la API tiene que negarlo.
router.use(authMiddleware, requireRole('admin'));

function slugify(text) {
  const base = (text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return base || 'item';
}

async function uniqueId(table, label) {
  const base = slugify(label);
  let id = base;
  let n = 2;
  while (await queryOne(`SELECT id FROM ${table} WHERE id = ?`, [id])) {
    id = `${base}_${n}`;
    n += 1;
  }
  return id;
}

router.get('/', async (req, res) => {
  try {
    const groups = await query('SELECT * FROM fixed_expense_groups ORDER BY sort_order, label');
    const templates = await query('SELECT * FROM fixed_expense_templates ORDER BY sort_order, label');
    res.json({ data: { groups, templates }, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

// ---- Grupos ----

router.post('/groups', async (req, res) => {
  try {
    const { label } = req.body;
    if (!label?.trim()) return res.status(400).json({ data: null, error: 'El nombre es requerido' });
    const id = await uniqueId('fixed_expense_groups', label);
    const [{ maxOrder } = {}] = await query(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS maxOrder FROM fixed_expense_groups'
    );
    await query('INSERT INTO fixed_expense_groups (id, label, sort_order) VALUES (?, ?, ?)', [
      id, label.trim(), maxOrder ?? 0,
    ]);
    const row = await queryOne('SELECT * FROM fixed_expense_groups WHERE id = ?', [id]);
    res.status(201).json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.put('/groups/:id', async (req, res) => {
  try {
    const { label, sort_order } = req.body;
    const existing = await queryOne('SELECT * FROM fixed_expense_groups WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ data: null, error: 'Grupo no encontrado' });
    await query('UPDATE fixed_expense_groups SET label = ?, sort_order = ? WHERE id = ?', [
      label?.trim() || existing.label,
      sort_order ?? existing.sort_order,
      req.params.id,
    ]);
    const row = await queryOne('SELECT * FROM fixed_expense_groups WHERE id = ?', [req.params.id]);
    res.json({ data: row, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

router.delete('/groups/:id', async (req, res) => {
  try {
    const [{ n } = {}] = await query(
      'SELECT COUNT(*) AS n FROM fixed_expense_templates WHERE group_id = ?', [req.params.id]
    );
    if (Number(n) > 0) {
      return res.status(409).json({
        data: null,
        error: `No se puede eliminar: tiene ${n} ítem(s). Moveló o eliminalo primero.`,
      });
    }
    await query('DELETE FROM fixed_expense_groups WHERE id = ?', [req.params.id]);
    res.json({ data: null, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

// ---- Ítems ----

router.post('/', async (req, res) => {
  try {
    const { label, category, group_id } = req.body;
    if (!label?.trim()) return res.status(400).json({ data: null, error: 'El nombre es requerido' });
    if (!category) return res.status(400).json({ data: null, error: 'La categoría es requerida' });
    if (!group_id) return res.status(400).json({ data: null, error: 'El grupo es requerido' });
    const id = await uniqueId('fixed_expense_templates', label);
    const [{ maxOrder } = {}] = await query(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS maxOrder FROM fixed_expense_templates WHERE group_id = ?',
      [group_id]
    );
    await query(
      'INSERT INTO fixed_expense_templates (id, label, category, group_id, sort_order) VALUES (?, ?, ?, ?, ?)',
      [id, label.trim(), category, group_id, maxOrder ?? 0]
    );
    const row = await queryOne('SELECT * FROM fixed_expense_templates WHERE id = ?', [id]);
    res.status(201).json({ data: row, error: null });
  } catch (err) {
    console.error(err);
    if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_NO_REFERENCED_ROW') {
      return res.status(400).json({ data: null, error: 'El grupo no existe' });
    }
    sendError(res, err, { data: null });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const existing = await queryOne('SELECT * FROM fixed_expense_templates WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ data: null, error: 'Ítem no encontrado' });
    const { label, category, group_id, sort_order } = req.body;
    await query(
      'UPDATE fixed_expense_templates SET label = ?, category = ?, group_id = ?, sort_order = ? WHERE id = ?',
      [
        label?.trim() || existing.label,
        category || existing.category,
        group_id || existing.group_id,
        sort_order ?? existing.sort_order,
        req.params.id,
      ]
    );
    const row = await queryOne('SELECT * FROM fixed_expense_templates WHERE id = ?', [req.params.id]);
    res.json({ data: row, error: null });
  } catch (err) {
    console.error(err);
    if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_NO_REFERENCED_ROW') {
      return res.status(400).json({ data: null, error: 'El grupo no existe' });
    }
    sendError(res, err, { data: null });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM fixed_expense_templates WHERE id = ?', [req.params.id]);
    res.json({ data: null, error: null });
  } catch (err) {
    sendError(res, err, { data: null });
  }
});

export default router;
