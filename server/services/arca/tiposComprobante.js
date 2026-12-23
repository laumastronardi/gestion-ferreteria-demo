/**
 * Notas de crédito (códigos AFIP). "Mis Comprobantes" exporta sus importes en
 * POSITIVO, igual que una factura: el signo lo da el tipo. Una nota de crédito
 * emitida RESTA débito fiscal y una recibida RESTA crédito fiscal, así que en
 * cualquier suma hay que invertirla — sumarla como positiva infla los dos lados.
 *
 *   3/8/13  Nota de Crédito A/B/C       21  Nota de Crédito E (exportación)
 *   53      Nota de Crédito M           110 Tique Nota de Crédito
 *   112/113/114  Tique Nota de Crédito A/B/C
 *   203/208/213  Nota de Crédito Electrónica MiPyMEs (FCE) A/B/C
 *
 * Las notas de DÉBITO (2, 7, 12, ...) suman como una factura: no van acá.
 * Espejado en src/constants/arcaTipoComprobante.js (un test verifica que coincidan).
 */
export const NOTAS_CREDITO = [3, 8, 13, 21, 53, 110, 112, 113, 114, 203, 208, 213];

const NC_SQL = NOTAS_CREDITO.join(', ');

/** Expresión SQL de `columna` con signo: negativa para notas de crédito. Solo para nombres de columna fijos del código. */
export function conSigno(columna) {
  return `CASE WHEN tipo_comprobante IN (${NC_SQL}) THEN -${columna} ELSE ${columna} END`;
}

export function esNotaCredito(tipo) {
  return NOTAS_CREDITO.includes(Number(tipo));
}
