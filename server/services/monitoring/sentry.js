import * as Sentry from '@sentry/node';
import { waitUntil } from '@vercel/functions';

/**
 * Sentry en la API. Se activa sólo si está SENTRY_DSN (en local y en los tests
 * queda apagado y no hace nada).
 *
 * Qué se manda: errores inesperados (los que terminan en el 500 genérico de
 * server/middleware/errors.js) con la ruta, el método y el id/rol del usuario.
 * Qué NO se manda: el cuerpo del pedido (montos, CBU, CUIT), el header
 * Authorization, cookies ni la IP.
 */

let enabled = false;

export function initSentry(env = process.env) {
  if (!env.SENTRY_DSN || enabled) return enabled;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    // production / preview (staging) en Vercel; development en local.
    environment: env.VERCEL_ENV || env.NODE_ENV || 'development',
    release: env.VERCEL_GIT_COMMIT_SHA || undefined,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  });
  enabled = true;
  return enabled;
}

/** Saca del evento lo que no tiene que salir del servidor. */
export function scrubEvent(event) {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    if (event.request.headers) {
      for (const h of Object.keys(event.request.headers)) {
        if (/^(authorization|cookie|x-forwarded-for|x-real-ip)$/i.test(h)) delete event.request.headers[h];
      }
    }
  }
  if (event.user) event.user = { id: event.user.id, role: event.user.role };
  return event;
}

/**
 * Reporta un error con el contexto del pedido. En Vercel la función se congela
 * apenas responde: `waitUntil` la mantiene viva hasta que el evento se envía.
 */
export function reportError(err, req) {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    if (req) {
      scope.setTag('route', `${req.method} ${req.baseUrl || ''}${req.route?.path || ''}`);
      scope.setContext('request', { method: req.method, url: req.originalUrl });
      if (req.user) scope.setUser({ id: String(req.user.id), role: req.user.role });
      if (req.triggerSrc) scope.setTag('trigger', req.triggerSrc);
    }
    Sentry.captureException(err);
  });
  try {
    waitUntil(Sentry.flush(2000));
  } catch {
    // Fuera de Vercel no hay contexto de request: el envío sigue en segundo plano.
  }
}

export { Sentry };
