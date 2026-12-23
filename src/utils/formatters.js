// src/utils/formatters.js
/**
 * Utilidades de formateo compartidas en toda la aplicación
 * NOTA: Para manejo de fechas, usar utils/dateTime.js
 */

import { formatDateDisplay, createSafeDate, getCurrentDateArgentina } from './dateTime';

/**
 * Formatea horas mostrando decimales solo cuando es necesario
 * @param {number|string} hours - Horas a formatear
 * @returns {string} - Horas formateadas
 */
export const formatHours = (hours) => {
  const num = Number(hours);
  return num % 1 === 0 ? num.toString() : num.toFixed(1);
};

/**
 * Formatea fechas para mostrar en la interfaz
 * @deprecated Usar formatDateDisplay de utils/dateTime.js
 * @param {string} dateString - Fecha en formato ISO
 * @param {object} options - Opciones de formateo
 * @returns {string} - Fecha formateada
 */
export const formatDate = (dateString, options = {}) => {
  // Removed console.warn to eliminate warning spam
  return formatDateDisplay(dateString, options);
};

/**
 * Formatea fechas de forma compacta
 * @param {string} dateString - Fecha en formato ISO
 * @returns {string} - Fecha formateada compacta
 */
export const formatDateCompact = (dateString) => {
  return formatDateDisplay(dateString, {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit'
  });
};

/**
 * Genera opciones de años para selects
 * @param {number} range - Rango de años (por defecto 10)
 * @param {number} centerOffset - Desplazamiento del centro (por defecto -5)
 * @returns {Array<string>} - Array de años como strings
 */
export const generateYearOptions = (range = 10, centerOffset = -5) => {
  return Array.from({ length: range }, (_, i) => {
    const year = getCurrentDateArgentina().getFullYear() + centerOffset + i;
    return year.toString();
  });
};

/**
 * Parsing seguro de números flotantes
 * @param {any} value - Valor a parsear
 * @returns {number} - Número parseado o 0 si no es válido
 */
export const safeParseFloat = (value) => {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 0 : parsed;
};

/**
 * Parsing seguro de números enteros
 * @param {any} value - Valor a parsear
 * @returns {number} - Número parseado o 0 si no es válido
 */
export const safeParseInt = (value) => {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? 0 : parsed;
};

/**
 * DEPRECATED: Usar dateTime.js en su lugar
 * Crea una fecha local segura desde un string YYYY-MM-DD
 * Evita problemas de zona horaria
 * @deprecated Usar createSafeDate de utils/dateTime.js
 * @param {string} dateString - Fecha en formato YYYY-MM-DD
 * @returns {Date} - Fecha local
 */
export const createLocalDate = (dateString) => {
  console.warn('createLocalDate está deprecado. Usar createSafeDate de utils/dateTime.js');
  if (!dateString) return null;
  const [year, month, day] = dateString.split('-');
  return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
};

/**
 * DEPRECATED: Usar dateTime.js en su lugar
 * Formatea una fecha local sin problemas de zona horaria
 * @deprecated Usar formatDateDisplay de utils/dateTime.js
 * @param {string} dateString - Fecha en formato YYYY-MM-DD
 * @param {object} options - Opciones de formato
 * @returns {string} - Fecha formateada
 */
export const formatLocalDate = (dateString, options = {}) => {
  console.warn('formatLocalDate está deprecado. Usar formatDateDisplay de utils/dateTime.js');
  if (!dateString) return '';
  
  const defaultOptions = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...options
  };
  
  const localDate = createLocalDate(dateString);
  return localDate ? localDate.toLocaleDateString('es-AR', defaultOptions) : '';
};
