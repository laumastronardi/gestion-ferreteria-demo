// El IVA de los comprobantes de ARCA. Lo usan Fiscal y Análisis: la cuenta es una sola para que den lo mismo.
import { formatDateDisplay } from './dateTime';

export const ETIQUETAS_IMPUESTO = {
  iva_2_5: 'IVA 2,5%',
  iva_5: 'IVA 5%',
  iva_10_5: 'IVA 10,5%',
  iva_21: 'IVA 21%',
  iva_27: 'IVA 27%',
};

export const sumaIva = (impuestos) =>
  // Sólo alícuotas conocidas: un campo nuevo del backend que todavía no
  // tiene etiqueta no debe sumarse en silencio a "IVA total".
  Object.entries(impuestos).reduce((acc, [campo, n]) => (ETIQUETAS_IMPUESTO[campo] ? acc + n : acc), 0);

/**
 * El IVA de un período: el de los emitidos menos el de los recibidos. Las notas de crédito ya vienen restadas del
 * servidor. Un lado sin comprobantes va en null, que no es lo mismo que $0.
 * @param {object} totales - lo que devuelve getComprobantesTotales
 * @param {object} estado - lo que devuelve getArcaStatus
 * @param {string} desde - primer día del período, 'AAAA-MM-DD'
 */
export function resumirIva({ emitido, recibido }, estado, desde) {
  const ventas = emitido.cantidad ? sumaIva(emitido.impuestos) : null;
  const compras = recibido.cantidad ? sumaIva(recibido.impuestos) : null;
  return {
    ventas,
    compras,
    saldo: ventas == null && compras == null ? null : (ventas || 0) - (compras || 0),
    sincronizadoHasta: estado.synced_until || null,
    // El período arranca antes de lo que está sincronizado sin huecos: el IVA puede estar incompleto y hay que decirlo.
    faltaAntesDe: estado.synced_from && desde < estado.synced_from ? formatDateDisplay(estado.synced_from) : null,
  };
}
