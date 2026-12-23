import { api } from '../../api/client';

/**
 * Comprobantes de AFIP/ARCA — lectura y disparo manual.
 *
 * La ingesta en sí no vive acá: un proceso aparte escribe directo a
 * `POST /api/arca/comprobantes` con su propio secreto, no con el JWT del
 * usuario. Esta capa sólo cubre lo que la UI necesita: ver estado, listar, y
 * pedir una corrida (que el worker ejecuta de forma asíncrona).
 */

/** Última corrida + historial, y qué fechas están sincronizadas (`synced_from`, `synced_until`). */
export async function getArcaStatus() {
  return api.get('/arca/status');
}

function aQueryString(params) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    qs.set(key, String(value));
  }
  return qs.toString();
}

/**
 * @param {object} [params]
 * @param {'emitido'|'recibido'} [params.direccion]
 * @param {string} [params.from] - 'YYYY-MM-DD'
 * @param {string} [params.to] - 'YYYY-MM-DD'
 * @param {string} [params.cuit] - CUIT/DNI de la contraparte, sin guiones
 * @param {string|number} [params.numero]
 * @param {number} [params.page]
 * @param {number} [params.pageSize]
 * @param {'fecha'|'tipo'|'punto_venta'|'numero'|'doc'|'importe'|'cae'|'direccion'} [params.sortBy]
 * @param {'asc'|'desc'} [params.sortDir]
 * @param {number[]} [params.tipos] - códigos de tipo_comprobante; se mandan como CSV ("1,6,11")
 */
export async function getComprobantes(params = {}) {
  const query = aQueryString(params);
  return api.get(`/arca/comprobantes${query ? `?${query}` : ''}`);
}

/**
 * Totales del mismo filtro que `getComprobantes` (direccion/from/to/cuit/numero/tipos,
 * sin page/pageSize/sort — se ignoran si vienen) — sobre todo lo que matchea, no sólo
 * la página visible. Para el resumen arriba de la tabla.
 * @param {object} [params] - mismos filtros que getComprobantes
 */
export async function getComprobantesTotales(params = {}) {
  const query = aQueryString(params);
  return api.get(`/arca/comprobantes/totales${query ? `?${query}` : ''}`);
}

/**
 * Pide una corrida manual. No ejecuta la ingesta en la misma request: dispara
 * el workflow de GitHub Actions y devuelve `202` apenas lo confirma — el
 * resultado aparece después en el historial de `getArcaStatus()`.
 *
 * @param {object} [rango]
 * @param {string} [rango.from] - 'YYYY-MM-DD'; sin rango, el workflow usa su ventana por defecto
 * @param {string} [rango.to] - 'YYYY-MM-DD'; máximo 365 días de diferencia con `from`
 */
export async function dispatchArcaSync(rango) {
  return api.post('/arca/dispatch', rango?.from && rango?.to ? rango : undefined);
}
