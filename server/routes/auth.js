import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { query, queryOne } from '../db/connection.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/loginRateLimit.js';

const VALID_ROLES = ['admin', 'empleado'];

const router = Router();

router.post('/login', loginRateLimiter.middleware, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email y contraseña requeridos' });
    }

    const user = await queryOne(
      'SELECT * FROM user_profiles WHERE email = ? AND is_active = 1',
      [email]
    );

    if (!user) {
      loginRateLimiter.recordFailure(req);
      return res.status(401).json({ success: false, error: 'Credenciales inválidas' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      loginRateLimiter.recordFailure(req);
      return res.status(401).json({ success: false, error: 'Credenciales inválidas' });
    }
    loginRateLimiter.recordSuccess(req);

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { password: _, ...userWithoutPassword } = user;
    res.json({
      success: true,
      token,
      user: { id: user.id, email: user.email },
      userProfile: userWithoutPassword
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, error: 'Error en el servidor' });
  }
});

// Alta de usuarios: solo un admin logueado puede crear o reactivar cuentas.
router.post('/register', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const { email, password, fullName, role } = req.body;
    if (!email || !password || !fullName) {
      return res.status(400).json({ success: false, error: 'Datos incompletos' });
    }
    if (role !== undefined && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: 'Rol inválido' });
    }

    const existing = await queryOne('SELECT id, is_active FROM user_profiles WHERE email = ?', [email]);
    const hashedPassword = await bcrypt.hash(password, 10);

    if (existing) {
      if (existing.is_active) {
        return res.status(400).json({ success: false, error: 'Ya existe un usuario activo con ese email' });
      }
      // Usuario desactivado: reactivar y actualizar datos
      await query(
        `UPDATE user_profiles SET password = ?, full_name = ?, role = ?, is_active = 1, updated_at = NOW()
         WHERE id = ?`,
        [hashedPassword, fullName || email.split('@')[0], role || 'empleado', existing.id]
      );
      const user = await queryOne('SELECT id, email, full_name, role, is_active FROM user_profiles WHERE id = ?', [existing.id]);
      return res.status(200).json({ success: true, user });
    }

    const id = crypto.randomUUID();
    await query(
      `INSERT INTO user_profiles (id, email, password, full_name, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [id, email, hashedPassword, fullName || email.split('@')[0], role || 'empleado']
    );

    const user = await queryOne('SELECT id, email, full_name, role, is_active FROM user_profiles WHERE id = ?', [id]);
    res.status(201).json({ success: true, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, error: 'Error en el servidor' });
  }
});

export default router;
