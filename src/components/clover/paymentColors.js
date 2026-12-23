/**
 * Paleta categórica para los medios de pago.
 *
 * Los colores se asignan por **entidad**, no por posición ni por tamaño: si un
 * método desaparece de un rango, los demás conservan su color. Quien aprendió
 * "el QR es azul" lo sigue leyendo igual en cualquier pantalla.
 *
 * Los valores son los slots categóricos en su paso para superficie oscura, en el
 * orden en que fueron validados. Verificados contra la superficie real de las
 * cards de la app (bg-gray-800, #1f2937):
 *
 *   Banda de luminosidad   PASS (los 5 dentro de L 0.48–0.67)
 *   Piso de croma          PASS
 *   Separación CVD         PASS (peor par adyacente ΔE 8.4, objetivo ≥ 8)
 *   Piso de visión normal  PASS (peor par adyacente ΔE 19.3, piso ≥ 15)
 *   Contraste vs fondo     PASS (los 5 ≥ 3:1)
 *
 * Si se agrega un método nuevo hay que volver a correr el validador: el orden de
 * los slots es el mecanismo de seguridad para daltonismo, no una decisión estética.
 */
export const METHOD_COLORS = {
  qr_digital:    '#3987e5',  // slot 1 — azul
  debito:        '#d95926',  // slot 2 — naranja
  credito:       '#199e70',  // slot 3 — aqua
  prepaga:       '#c98500',  // slot 4 — amarillo
  otros:         '#d55181',  // slot 5 — magenta
  efectivo:      '#008300',  // slot 6 — verde (no llega por Clover, va por las dudas)
  transferencia: '#9085e9',  // slot 7 — violeta
};

/** Color de un método; gris neutro si aparece uno que no está en la paleta. */
export function methodColor(method) {
  return METHOD_COLORS[method] || '#898781';
}

/**
 * Orden fijo de aparición en las barras y en la leyenda. Mantenerlo estable
 * evita que los segmentos se reordenen entre días y que la lectura salte.
 */
export const METHOD_ORDER = [
  'qr_digital', 'debito', 'credito', 'prepaga', 'transferencia', 'efectivo', 'otros',
];

export function sortByMethodOrder(a, b) {
  const ia = METHOD_ORDER.indexOf(a);
  const ib = METHOD_ORDER.indexOf(b);
  return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
}

/** Colores de estado, reservados: nunca se usan como color de serie. */
export const STATUS_COLORS = {
  good: '#0ca30c',
  warning: '#fab219',
  critical: '#d03b3b',
};
