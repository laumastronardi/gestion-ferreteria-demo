/** Formateo compartido entre las vistas de la sincronización. */

export const money = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(n || 0);

/** Sin centavos: para totales grandes donde los decimales son ruido. */
export const moneyRound = (n) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(n || 0);

/**
 * 'YYYY-MM-DD' -> { wd: 'Dom', dm: '02/08' }
 *
 * Se arma la fecha con los componentes por separado en vez de `new Date(iso)`:
 * ese constructor interpreta el string como UTC y en Argentina devolvería el día
 * anterior.
 */
export function dayLabel(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const wd = date.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
  return {
    wd: wd.charAt(0).toUpperCase() + wd.slice(1),
    dm: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
  };
}
