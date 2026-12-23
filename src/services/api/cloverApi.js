import { api } from '../../api/client';

/**
 * Sincronización de ventas con la terminal Clover.
 *
 * El backend es idempotente: correr el mismo rango dos veces no duplica nada,
 * sólo corrige montos si entraron pagos tardíos.
 */

/**
 * @param {object} params
 * @param {number} [params.days] - últimos N días (por defecto 2 en el backend)
 * @param {string} [params.startDate] - 'YYYY-MM-DD'; con JWT puede ser anterior a la fecha de corte
 * @param {string} [params.endDate]
 * @param {boolean} [params.dryRun] - calcula los totales sin escribir en daily_sales
 */
export async function syncClover({ days, startDate, endDate, dryRun } = {}) {
  const qs = new URLSearchParams();
  if (startDate && endDate) {
    qs.set('startDate', startDate);
    qs.set('endDate', endDate);
  } else if (days) {
    qs.set('days', String(days));
  }
  if (dryRun) qs.set('dryRun', '1');

  const query = qs.toString();
  return api.post(`/clover/sync${query ? `?${query}` : ''}`);
}

/** Últimas corridas + configuración vigente, para el panel. */
export async function getCloverStatus() {
  return api.get('/clover/status');
}

/** Tenders de la terminal contrastados con el mapeo del código. */
export async function getCloverTenders() {
  return api.get('/clover/tenders');
}
