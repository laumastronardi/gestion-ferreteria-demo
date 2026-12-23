import jwt from 'jsonwebtoken';
import { timingSafeEqual } from 'crypto';
import { queryOne } from '../db/connection.js';
import { sendError } from './errors.js';

export async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Token requerido' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  // Aparte del token: si falla la base no es un 401, porque la app cerraría la sesión de todos.
  try {
    const user = await queryOne(
      'SELECT id, email, full_name, role, is_active FROM user_profiles WHERE id = ? AND is_active = 1',
      [decoded.userId]
    );
    if (!user) {
      return res.status(401).json({ error: 'Usuario no válido' });
    }
    req.user = user;
  } catch (err) {
    return sendError(res, err);
  }
  next();
}

function safeEquals(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Acepta dos identidades distintas, y la diferencia importa:
 *
 * - CRON_SECRET  -> `req.triggerSrc = 'cron'`. Es el disparador automático
 *   (Vercel Cron manda `Authorization: Bearer <CRON_SECRET>` en un GET, sin
 *   sesión). Las rutas lo limitan a la ventana reciente, así que un job
 *   automático nunca puede reescribir el histórico.
 * - JWT de usuario -> `req.triggerSrc = 'manual'`. Habilita rango libre hacia
 *   atrás, que es la sincronización manual desde la UI.
 */
export function cronOrAuth(req, res, next) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (secret && token && safeEquals(token, secret)) {
    req.triggerSrc = 'cron';
    return next();
  }

  req.triggerSrc = 'manual';
  return authMiddleware(req, res, next);
}

/**
 * Autentica al proceso que carga los comprobantes de ARCA contra su
 * propio secreto `ARCA_WORKER_SECRET`, deliberadamente distinto de
 * `CRON_SECRET`.
 *
 * `cronOrAuth` autentica un *disparador*: si se filtra, deja disparar un
 * sync cuyo dato igual viene de la fuente externa. El endpoint que protege
 * `workerOnly` es un *escritor*: si se filtrara el mismo secreto, dejaría
 * inyectar comprobantes fiscales fabricados. Compartir el secreto acoplaría
 * los dos riesgos.
 */
export function workerOnly(req, res, next) {
  const secret = process.env.ARCA_WORKER_SECRET;
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!secret || !token || !safeEquals(token, secret)) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  req.triggerSrc = 'worker';
  next();
}

/**
 * Chequeo de rol server-side. La autorización fina por permiso vive en el
 * cliente (`src/constants/roles.js`); este middleware protege en el servidor
 * los recursos que no alcanza con ocultar en la UI. Se chequea el rol y no el
 * permiso para no duplicar en el servidor la tabla de permisos del cliente.
 */
export function requireRole(...allowedRoles) {
  return function (req, res, next) {
    if (!allowedRoles.includes(req.user?.role)) {
      return res.status(403).json({ error: 'No tenés permisos para acceder a este recurso' });
    }
    next();
  };
}
