/**
 * Límite de intentos FALLIDOS de login por IP, en memoria.
 *
 * Solo cuentan los fallos (un login correcto resetea el contador), así que un
 * usuario que se equivoca un par de veces no queda bloqueado. Se limita por IP
 * y no por email a propósito: limitar por email dejaría que cualquiera bloquee
 * la cuenta de un admin con intentos falsos.
 *
 * Limitación conocida: en Vercel la memoria es por instancia de la función,
 * así que el límite es "por instancia" y no global. Frena la fuerza bruta
 * simple desde una IP; un límite estricto requeriría persistirlo en la base.
 */

export function createLoginRateLimiter({ maxFailures = 10, windowMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
  const failures = new Map(); // ip -> { count, resetAt }

  function prune(t) {
    for (const [ip, entry] of failures) {
      if (entry.resetAt <= t) failures.delete(ip);
    }
  }

  function entryFor(ip) {
    const t = now();
    const entry = failures.get(ip);
    if (entry && entry.resetAt <= t) {
      failures.delete(ip);
      return null;
    }
    return entry || null;
  }

  return {
    /** Middleware: corta con 429 si la IP ya agotó los intentos. */
    middleware(req, res, next) {
      const entry = entryFor(clientIp(req));
      if (entry && entry.count >= maxFailures) {
        const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now()) / 1000));
        res.set('Retry-After', String(retryAfter));
        return res.status(429).json({
          success: false,
          error: `Demasiados intentos fallidos. Probá de nuevo en ${Math.ceil(retryAfter / 60)} minuto(s).`,
        });
      }
      next();
    },

    recordFailure(req) {
      const t = now();
      if (failures.size > 10000) prune(t);
      const ip = clientIp(req);
      const entry = entryFor(ip);
      if (entry) entry.count += 1;
      else failures.set(ip, { count: 1, resetAt: t + windowMs });
    },

    recordSuccess(req) {
      failures.delete(clientIp(req));
    },
  };
}

/** En Vercel la IP real del cliente es el primer valor de x-forwarded-for. */
export function clientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export const loginRateLimiter = createLoginRateLimiter();
