/**
 * Configuración global para aplicar zona horaria argentina automáticamente
 * Este archivo debe importarse una sola vez al inicio de la aplicación
 */

import { getCurrentDateString, getCurrentDateTimeString } from './dateTime';

/**
 * Aplica configuración global de fechas para toda la aplicación
 */
export const configureDateSettings = () => {
  // Configurar Intl para usar zona horaria argentina por defecto
  if (typeof window !== 'undefined') {
    // Override de Date.prototype.toLocaleDateString para usar zona horaria argentina
    const originalToLocaleDateString = Date.prototype.toLocaleDateString;
    Date.prototype.toLocaleDateString = function(locales = 'es-AR', options = {}) {
      const defaultOptions = {
        timeZone: 'America/Argentina/Buenos_Aires',
        ...options
      };
      return originalToLocaleDateString.call(this, locales, defaultOptions);
    };

    // Override de Date.prototype.toLocaleString para usar zona horaria argentina
    const originalToLocaleString = Date.prototype.toLocaleString;
    Date.prototype.toLocaleString = function(locales = 'es-AR', options = {}) {
      const defaultOptions = {
        timeZone: 'America/Argentina/Buenos_Aires',
        ...options
      };
      return originalToLocaleString.call(this, locales, defaultOptions);
    };

    // Override de Date.prototype.toLocaleTimeString para usar zona horaria argentina
    const originalToLocaleTimeString = Date.prototype.toLocaleTimeString;
    Date.prototype.toLocaleTimeString = function(locales = 'es-AR', options = {}) {
      const defaultOptions = {
        timeZone: 'America/Argentina/Buenos_Aires',
        ...options
      };
      return originalToLocaleTimeString.call(this, locales, defaultOptions);
    };

  }
};

/**
 * Utilidades para inputs de formulario que manejan fechas
 */
export const getFormDateDefaults = () => {
  return {
    defaultDate: getCurrentDateString(),
    defaultDateTime: getCurrentDateTimeString(),
    pattern: '\\d{4}-\\d{2}-\\d{2}', // Para validación HTML5
    placeholder: 'YYYY-MM-DD'
  };
};

/**
 * Middleware para interceptar respuestas de API y normalizar fechas
 */
export const normalizeDatesInResponse = (data) => {
  if (!data) return data;

  // Si es array, procesar cada elemento
  if (Array.isArray(data)) {
    return data.map(item => normalizeDatesInResponse(item));
  }

  // Si es objeto, procesar cada propiedad
  if (typeof data === 'object' && data !== null) {
    const normalized = { ...data };
    
    Object.keys(normalized).forEach(key => {
      const value = normalized[key];
      
      // Detectar campos que podrían ser fechas
      if (typeof value === 'string') {
        // Campos con nombres comunes de fecha
        const dateFields = ['date', 'created_at', 'updated_at', 'timestamp', 'fecha', 'vencimiento'];
        const isDateField = dateFields.some(field => 
          key.toLowerCase().includes(field) || 
          key.toLowerCase().endsWith('_date') ||
          key.toLowerCase().endsWith('_at')
        );

        // O strings que parecen fechas ISO
        const looksLikeDate = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}.*)?$/.test(value);

        if (isDateField || looksLikeDate) {
          // Normalizar la fecha para asegurar formato consistente
          const date = new Date(value);
          if (!isNaN(date.getTime())) {
            // Para fechas simples (YYYY-MM-DD), mantener como string
            if (value.match(/^\d{4}-\d{2}-\d{2}$/)) {
              normalized[key] = value; // Ya está en formato correcto
            } else {
              // Para timestamps, convertir a zona horaria argentina
              normalized[key] = new Date(value).toLocaleString('sv-SE', {
                timeZone: 'America/Argentina/Buenos_Aires'
              });
            }
          }
        }
      }
      
      // Recursivo para objetos anidados
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        normalized[key] = normalizeDatesInResponse(value);
      }
    });

    return normalized;
  }

  return data;
};
