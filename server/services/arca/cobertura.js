/**
 * El último tramo de fechas sincronizado sin huecos, a partir de los rangos de
 * las corridas ordenados del más nuevo al más viejo. Si la sincronización
 * estuvo caída más días de los que después recupera, lo de antes del hueco no
 * cuenta: ahí pueden faltar comprobantes.
 */
export function coberturaSinHuecos(rangos) {
  if (!rangos.length) return { synced_from: null, synced_until: null };
  const diaAnterior = (dia) => new Date(Date.parse(dia) - 86400000).toISOString().slice(0, 10);
  let desde = rangos[0].desde;
  for (const rango of rangos) {
    if (rango.hasta < diaAnterior(desde)) break;
    if (rango.desde < desde) desde = rango.desde;
  }
  return { synced_from: desde, synced_until: rangos[0].hasta };
}
