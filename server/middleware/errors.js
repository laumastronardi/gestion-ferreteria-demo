/**
 * Respuesta de error uniforme para los handlers de la API.
 *
 * Antes cada ruta devolvía `err.message` tal cual: un error de MySQL le
 * mostraba al navegador nombres de tablas, columnas e índices. Ahora:
 *
 * - Errores conocidos de la base -> status y mensaje en castellano.
 * - Errores marcados con `err.expose = true` (pensados para el usuario, p. ej.
 *   "Faltan credenciales de Clover") -> 500 con su mensaje.
 * - Cualquier otro -> 500 genérico; el detalle queda sólo en el log del server.
 *
 * `shape` conserva el formato de respuesta de cada router ({ data: null },
 * { success: false }, etc.) para no romper a los clientes existentes.
 */

// El importador de facturas detecta duplicados por este texto
// (src/services/suppliers/import.js): si se cambia, cambiarlo allá también.
export const DUPLICATE_MESSAGE = 'Ya existe un registro con esos datos';

const DB_ERRORS = {
  ER_DUP_ENTRY: [409, DUPLICATE_MESSAGE],
  ER_ROW_IS_REFERENCED_2: [409, 'No se puede borrar: hay otros registros que dependen de este'],
  ER_NO_REFERENCED_ROW_2: [400, 'Hace referencia a un registro que no existe'],
};

import { reportError } from '../services/monitoring/sentry.js';

export const GENERIC_MESSAGE = 'Error interno del servidor. Probá de nuevo en un rato.';

export function sendError(res, err, shape = {}) {
  const known = DB_ERRORS[err?.code];
  if (known) {
    const [status, error] = known;
    return res.status(status).json({ ...shape, error });
  }

  const req = res.req;
  console.error(`[api] ${req?.method || ''} ${req?.originalUrl || ''} falló:`, err);
  reportError(err, req); // sólo los inesperados: los conocidos de la base ya volvieron arriba
  const error = err?.expose && err.message ? err.message : GENERIC_MESSAGE;
  return res.status(500).json({ ...shape, error });
}
