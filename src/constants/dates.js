export const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/**
 * Convierte el nombre del mes en español a número (1-12)
 */
export function convertMonthToNumber(monthName) {
  const index = MONTHS.indexOf(monthName);
  return index !== -1 ? index + 1 : 1;
}

/**
 * Convierte el número del mes (1-12) a nombre en español
 */
export function convertNumberToMonth(monthNumber) {
  return MONTHS[monthNumber - 1] || 'Enero';
}

/**
 * Convierte el nombre del mes en inglés a español
 */
export function convertMonthToSpanish(englishMonth) {
  const englishToSpanish = {
    'January': 'Enero',
    'February': 'Febrero',
    'March': 'Marzo',
    'April': 'Abril',
    'May': 'Mayo',
    'June': 'Junio',
    'July': 'Julio',
    'August': 'Agosto',
    'September': 'Septiembre',
    'October': 'Octubre',
    'November': 'Noviembre',
    'December': 'Diciembre'
  };
  return englishToSpanish[englishMonth] || englishMonth;
}
