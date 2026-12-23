/**
 * Utilidades centralizadas para manejo de fechas y horarios
 * Maneja zona horaria Argentina (GMT-3) de forma consistente
 */

// Configuración de zona horaria
const TIMEZONE_ARGENTINA = 'America/Argentina/Buenos_Aires';
const UTC_OFFSET_ARGENTINA = -3; // GMT-3

/**
 * Obtiene la fecha actual en zona horaria argentina
 * @returns {Date} Fecha actual en Argentina
 */
export const getCurrentDateArgentina = () => {
  return new Date(new Date().toLocaleString("en-US", { timeZone: TIMEZONE_ARGENTINA }));
};

/**
 * Obtiene la fecha actual en formato YYYY-MM-DD (zona horaria argentina)
 * @returns {string} Fecha en formato ISO date
 */
export const getCurrentDateString = () => {
  const date = getCurrentDateArgentina();
  return formatDateToISO(date);
};

/**
 * Obtiene la fecha y hora actual completa en zona horaria argentina
 * @returns {string} Fecha y hora en formato ISO completo
 */
export const getCurrentDateTimeString = () => {
  const now = new Date();
  // Convertir a zona horaria argentina
  const argentinaTime = new Date(now.toLocaleString("en-US", { timeZone: TIMEZONE_ARGENTINA }));
  return argentinaTime.toISOString();
};

/**
 * Convierte una fecha a formato YYYY-MM-DD
 * @param {Date} date - Fecha a convertir
 * @returns {string} Fecha en formato ISO date
 */
export const formatDateToISO = (date) => {
  if (!date || !(date instanceof Date)) return '';
  
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
};

/**
 * Crea una fecha desde string YYYY-MM-DD evitando problemas de zona horaria
 * @param {string} dateString - Fecha en formato YYYY-MM-DD
 * @returns {Date|null} Fecha local o null si es inválida
 */
export const createSafeDate = (dateString) => {
  if (!dateString || typeof dateString !== 'string') return null;
  
  // Para formato YYYY-MM-DD, crear fecha local
  if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
    const [year, month, day] = dateString.split('-');
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  }
  
  // Para otros formatos, intentar parseo normal
  const parsed = new Date(dateString);
  return isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Formatea una fecha para mostrar en la interfaz (zona horaria argentina)
 * @param {string|Date} date - Fecha a formatear
 * @param {object} options - Opciones de formato
 * @returns {string} Fecha formateada
 */
export const formatDateDisplay = (date, options = {}) => {
  if (!date) return '';
  
  const defaultOptions = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: TIMEZONE_ARGENTINA,
    ...options
  };
  
  // Si es string YYYY-MM-DD, crear fecha local
  if (typeof date === 'string' && date.match(/^\d{4}-\d{2}-\d{2}$/)) {
    const safeDate = createSafeDate(date);
    if (!safeDate) return '';
    
    // Forzar formato DD/MM/YYYY manualmente para evitar problemas de localización
    const day = String(safeDate.getDate()).padStart(2, '0');
    const month = String(safeDate.getMonth() + 1).padStart(2, '0');
    const year = safeDate.getFullYear();
    return `${day}/${month}/${year}`;
  }
  
  // Para fechas completas, usar zona horaria
  const dateObj = date instanceof Date ? date : new Date(date);
  if (isNaN(dateObj.getTime())) return '';
  
  // Forzar formato DD/MM/YYYY manualmente para evitar problemas de localización
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${day}/${month}/${year}`;
};

/**
 * Formatea fecha y hora para mostrar en la interfaz
 * @param {string|Date} date - Fecha a formatear
 * @returns {string} Fecha y hora formateada
 */
export const formatDateTimeDisplay = (date) => {
  return formatDateDisplay(date, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
};

/**
 * Convierte fecha de Excel (número serial) a fecha JavaScript
 * @param {number} excelDate - Número serial de Excel
 * @returns {Date|null} Fecha JavaScript o null
 */
export const parseExcelDate = (excelDate) => {
  if (!excelDate || typeof excelDate !== 'number') return null;
  
  // Verificar que sea un número razonable para fecha
  if (excelDate <= 0 || excelDate > 100000) return null;
  
  try {
    // Excel usa 1900-01-01 como día 1 (pero tiene un bug del año bisiesto)
    const excelEpoch = new Date(1900, 0, 1);
    const jsDate = new Date(excelEpoch.getTime() + (excelDate - 2) * 24 * 60 * 60 * 1000);
    
    return isNaN(jsDate.getTime()) ? null : jsDate;
  } catch (error) {
    return null;
  }
};

/**
 * Convierte diferentes formatos de fecha a YYYY-MM-DD
 * @param {string|number|Date} dateValue - Valor de fecha a convertir
 * @returns {string|null} Fecha en formato YYYY-MM-DD o null
 */
export const normalizeDateToISO = (dateValue) => {
  if (!dateValue) return null;
  
  try {
    // Si ya es Date
    if (dateValue instanceof Date) {
      return formatDateToISO(dateValue);
    }
    
    // Si es número (Excel)
    if (typeof dateValue === 'number') {
      const excelDate = parseExcelDate(dateValue);
      return excelDate ? formatDateToISO(excelDate) : null;
    }
    
    // Si es string
    if (typeof dateValue === 'string') {
      const trimmed = dateValue.trim();
      if (!trimmed) return null;
      
      // Ya está en formato YYYY-MM-DD
      if (trimmed.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return trimmed;
      }
      
      // Formato DD/MM/YYYY
      if (trimmed.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
        const [day, month, year] = trimmed.split('/');
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      }
      
      // Formato DD-MM-YYYY
      if (trimmed.match(/^\d{1,2}-\d{1,2}-\d{4}$/)) {
        const [day, month, year] = trimmed.split('-');
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      }
      
      // Intentar parseo directo
      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) {
        return formatDateToISO(parsed);
      }
    }
    
    return null;
  } catch (error) {
    console.error('Error normalizando fecha:', error);
    return null;
  }
};

/**
 * Valida si una fecha está en formato correcto
 * @param {string} dateString - Fecha a validar
 * @returns {boolean} True si es válida
 */
export const isValidDateString = (dateString) => {
  if (!dateString || typeof dateString !== 'string') return false;
  
  const normalized = normalizeDateToISO(dateString);
  if (!normalized) return false;
  
  const date = createSafeDate(normalized);
  return date && !isNaN(date.getTime());
};

/**
 * Calcula la diferencia en días entre dos fechas
 * @param {string|Date} date1 - Primera fecha
 * @param {string|Date} date2 - Segunda fecha
 * @returns {number} Diferencia en días
 */
export const calculateDaysDifference = (date1, date2) => {
  const d1 = typeof date1 === 'string' ? createSafeDate(date1) : date1;
  const d2 = typeof date2 === 'string' ? createSafeDate(date2) : date2;
  
  if (!d1 || !d2) return 0;
  
  const diffTime = Math.abs(d2 - d1);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

/**
 * Obtiene el primer día del mes
 * @param {string|Date} date - Fecha de referencia
 * @returns {string} Primer día del mes en formato YYYY-MM-DD
 */
export const getFirstDayOfMonth = (date = null) => {
  const refDate = date ? (typeof date === 'string' ? createSafeDate(date) : date) : getCurrentDateArgentina();
  if (!refDate) return null;
  
  const firstDay = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
  return formatDateToISO(firstDay);
};

/**
 * Obtiene el último día del mes
 * @param {string|Date} date - Fecha de referencia
 * @returns {string} Último día del mes en formato YYYY-MM-DD
 */
export const getLastDayOfMonth = (date = null) => {
  const refDate = date ? (typeof date === 'string' ? createSafeDate(date) : date) : getCurrentDateArgentina();
  if (!refDate) return null;
  
  const lastDay = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0);
  return formatDateToISO(lastDay);
};

/**
 * Añade días a una fecha
 * @param {string|Date} date - Fecha base
 * @param {number} days - Días a añadir (puede ser negativo)
 * @returns {string} Nueva fecha en formato YYYY-MM-DD
 */
export const addDays = (date, days) => {
  const baseDate = typeof date === 'string' ? createSafeDate(date) : date;
  if (!baseDate) return null;
  
  const newDate = new Date(baseDate);
  newDate.setDate(newDate.getDate() + days);
  return formatDateToISO(newDate);
};

/**
 * Obtiene presets de fechas comunes
 * @returns {Array} Array de presets de fechas
 */
export const getDatePresets = () => {
  const today = getCurrentDateArgentina();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();
  
  return [
    {
      label: 'Hoy',
      value: 'today',
      startDate: formatDateToISO(today),
      endDate: formatDateToISO(today)
    },
    {
      label: 'Últimos 7 días',
      value: 'last7days',
      startDate: addDays(today, -7),
      endDate: formatDateToISO(today)
    },
    {
      label: 'Últimos 30 días',
      value: 'last30days',
      startDate: addDays(today, -30),
      endDate: formatDateToISO(today)
    },
    {
      label: 'Este mes',
      value: 'thismonth',
      startDate: getFirstDayOfMonth(today),
      endDate: getLastDayOfMonth(today)
    },
    {
      label: 'Mes pasado',
      value: 'lastmonth',
      startDate: getFirstDayOfMonth(addDays(today, -30)),
      endDate: getLastDayOfMonth(addDays(today, -30))
    },
    {
      label: 'Este año',
      value: 'thisyear',
      startDate: `${currentYear}-01-01`,
      endDate: `${currentYear}-12-31`
    },
    {
      label: 'Año pasado',
      value: 'lastyear',
      startDate: `${currentYear - 1}-01-01`,
      endDate: `${currentYear - 1}-12-31`
    }
  ];
};

/**
 * Convierte timestamp UTC de base de datos a fecha local
 * @param {string} utcTimestamp - Timestamp UTC de la base de datos
 * @returns {Date} Fecha en zona horaria local
 */
export const convertUTCToLocal = (utcTimestamp) => {
  if (!utcTimestamp) return null;
  
  const utcDate = new Date(utcTimestamp + 'Z'); // Asegurar que se trate como UTC
  return new Date(utcDate.getTime() + (UTC_OFFSET_ARGENTINA * 60 * 60 * 1000));
};

/**
 * Convierte fecha local a timestamp UTC para base de datos
 * @param {Date|string} localDate - Fecha local
 * @returns {string} Timestamp UTC para base de datos
 */
export const convertLocalToUTC = (localDate) => {
  if (!localDate) return null;
  
  const date = typeof localDate === 'string' ? createSafeDate(localDate) : localDate;
  if (!date) return null;
  
  // Restar el offset de Argentina para obtener UTC
  const utcDate = new Date(date.getTime() - (UTC_OFFSET_ARGENTINA * 60 * 60 * 1000));
  return utcDate.toISOString();
};

/**
 * Compara dos fechas para ordenamiento
 * @param {string|Date|null} dateA - Primera fecha
 * @param {string|Date|null} dateB - Segunda fecha
 * @returns {number} Resultado de comparación (-1, 0, 1)
 */
export const compareDate = (dateA, dateB) => {
  // Manejar valores null/undefined
  if (!dateA && !dateB) return 0;
  if (!dateA) return 1; // null va al final
  if (!dateB) return -1; // null va al final
  
  const a = dateA instanceof Date ? dateA : new Date(dateA);
  const b = dateB instanceof Date ? dateB : new Date(dateB);
  
  // Verificar si las fechas son válidas
  if (isNaN(a.getTime()) && isNaN(b.getTime())) return 0;
  if (isNaN(a.getTime())) return 1; // fechas inválidas van al final
  if (isNaN(b.getTime())) return -1; // fechas inválidas van al final
  
  return a.getTime() - b.getTime();
};

/**
 * Instante de una corrida, a partir de lo que devuelve MySQL.
 *
 * El servidor corre en UTC y la conexión usa dateStrings, así que el timestamp
 * llega como 'YYYY-MM-DD HH:MM:SS' **sin zona**. `new Date()` sobre ese string
 * lo interpreta como hora local, y en Argentina eso adelantaba todo 3 horas:
 * una sincronización de las 14:48 figuraba como 17:48. Hay que marcarlo como
 * UTC explícitamente para que el navegador lo pase a la hora local.
 * @param {string|Date} value - Timestamp sin zona devuelto por MySQL
 * @returns {Date|null} Fecha interpretada como UTC, o null si es inválida
 */
export const parseUtc = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  const s = String(value).trim();
  // si ya trae zona (Z o ±HH:MM) se respeta; si no, es UTC
  const iso = /[Zz]|[+-]\d{2}:?\d{2}$/.test(s) ? s.replace(' ', 'T') : `${s.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
};

/**
 * Fecha y hora de una corrida, ya en la hora local de quien mira.
 * @param {string|Date} value - Timestamp sin zona devuelto por MySQL
 * @returns {string} Fecha y hora formateada ('DD/MM HH:MM'), o el valor crudo si es inválido
 */
export const formatRunTime = (value) => {
  const d = parseUtc(value);
  if (!d) return value ? String(value) : '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * "hace 3 h", "hace 2 días" — el dato que se busca de un vistazo.
 * @param {string|Date} value - Timestamp sin zona devuelto por MySQL
 * @returns {string} Tiempo transcurrido en formato relativo
 */
export const timeAgo = (value) => {
  const d = parseUtc(value);
  if (!d) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'recién';
  if (mins < 60) return `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? 'hace 1 día' : `hace ${days} días`;
};

// Funciones de conveniencia para uso común
export const today = () => getCurrentDateString();
export const now = () => getCurrentDateTimeString();
export const formatDate = formatDateDisplay;
export const formatDateTime = formatDateTimeDisplay;
export const parseDate = normalizeDateToISO;
export const createDate = createSafeDate;
export const isValidDate = isValidDateString;
