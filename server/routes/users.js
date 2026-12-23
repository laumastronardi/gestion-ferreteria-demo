import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

const VALID_ROLES = ['admin', 'empleado'];

// Toda la gestión de usuarios es exclusiva de admin.
router.use(authMiddleware, requireRole('admin'));

router.get('/', async (req, res) => {
  try {
    const rows = await query(
      'SELECT id, email, full_name, role, is_active, created_at FROM user_profiles WHERE is_active = 1 ORDER BY created_at DESC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    sendError(res, err, { success: false });
  }
});

router.put('/:id/password', async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ success: false, error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await query('UPDATE user_profiles SET password = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, req.params.id]);
    const row = await queryOne('SELECT id, email, full_name, role, is_active FROM user_profiles WHERE id = ?', [req.params.id]);

    if (!row) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
    }

    res.json({ success: true, data: row });
  } catch (err) {
    sendError(res, err, { success: false });
  }
});

router.put('/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: 'Rol inválido' });
    }
    await query('UPDATE user_profiles SET role = ? WHERE id = ?', [role, req.params.id]);
    const row = await queryOne('SELECT id, email, full_name, role, is_active FROM user_profiles WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: row });
  } catch (err) {
    sendError(res, err, { success: false });
  }
});

router.put('/:id/status', async (req, res) => {
  try {
    const { isActive } = req.body;
    await query('UPDATE user_profiles SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, req.params.id]);
    const row = await queryOne('SELECT id, email, full_name, role, is_active FROM user_profiles WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: row });
  } catch (err) {
    sendError(res, err, { success: false });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await query('UPDATE user_profiles SET is_active = 0 WHERE id = ?', [req.params.id]);
    const row = await queryOne('SELECT id, email, full_name, role, is_active FROM user_profiles WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: row });
  } catch (err) {
    sendError(res, err, { success: false });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const rows = await query('SELECT role, is_active FROM user_profiles');
    const stats = { total: rows.length, active: rows.filter(r => r.is_active).length, byRole: {} };
    rows.forEach(r => { stats.byRole[r.role] = (stats.byRole[r.role] || 0) + 1; });
    res.json({ success: true, data: stats });
  } catch (err) {
    sendError(res, err, { success: false });
  }
});

export default router;
