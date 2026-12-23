/**
 * Códigos de tipo de comprobante de AFIP/ARCA. Compartido entre la tabla
 * (muestra el nombre) y el filtro (ofrece las opciones) para que no se
 * desalineen — ver src/components/arca/ComprobantesTable.jsx y TipoComprobanteFilter.jsx.
 */
export const TIPO_COMPROBANTE_LABELS = {
  1: 'Factura A', 2: 'Nota de Débito A', 3: 'Nota de Crédito A', 4: 'Recibo A',
  5: 'Nota de Venta al Contado A', 81: 'Tique Factura A', 63: 'Liquidación A',
  6: 'Factura B', 7: 'Nota de Débito B', 8: 'Nota de Crédito B', 9: 'Recibo B',
  10: 'Nota de Venta al Contado B', 82: 'Tique Factura B',
  11: 'Factura C', 12: 'Nota de Débito C', 13: 'Nota de Crédito C', 15: 'Recibo C',
  16: 'Nota de Venta al Contado C', 111: 'Tique Factura C',
  51: 'Factura M', 52: 'Nota de Débito M', 53: 'Nota de Crédito M',
  19: 'Factura E', 20: 'Nota de Débito E', 21: 'Nota de Crédito E',
  88: 'Remito Electrónico', 94: 'Remito X', 99: 'Otros (RG 1415)',
  17: 'Liquidación Servicios Públicos A', 18: 'Liquidación Servicios Públicos B',
  110: 'Tique Nota de Crédito', 112: 'Tique Nota de Crédito A', 113: 'Tique Nota de Crédito B',
  114: 'Tique Nota de Crédito C', 203: 'Nota de Crédito MiPyME A', 208: 'Nota de Crédito MiPyME B',
  213: 'Nota de Crédito MiPyME C',
};

export const tipoComprobanteLabel = (codigo) => TIPO_COMPROBANTE_LABELS[codigo] || `Tipo ${codigo}`;

/** Agrupado por letra, para el filtro — mismo orden en que ARCA documenta los códigos. */
export const TIPO_COMPROBANTE_GRUPOS = [
  { nombre: 'A', codigos: [1, 2, 3, 4, 5, 63, 81] },
  { nombre: 'B', codigos: [6, 7, 8, 9, 10, 82] },
  { nombre: 'C', codigos: [11, 12, 13, 15, 16, 111] },
  { nombre: 'M', codigos: [51, 52, 53] },
  { nombre: 'E', codigos: [19, 20, 21] },
  { nombre: 'Otros', codigos: [17, 18, 88, 94, 99] },
];

/**
 * Notas de crédito: sus importes vienen en positivo del export de ARCA pero
 * RESTAN (débito fiscal si son emitidas, crédito fiscal si son recibidas).
 * Espejo de server/services/arca/tiposComprobante.js — un test verifica que coincidan.
 */
export const NOTAS_CREDITO = [3, 8, 13, 21, 53, 110, 112, 113, 114, 203, 208, 213];

export const esNotaCredito = (tipo) => NOTAS_CREDITO.includes(Number(tipo));

/** Importe con signo para mostrar: negativo si es nota de crédito. */
export const importeConSigno = (tipo, monto) => (esNotaCredito(tipo) ? -Math.abs(Number(monto) || 0) : Number(monto) || 0);
