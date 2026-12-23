import { useCallback } from 'react';
import { captureError, captureMessage, addBreadcrumb } from '../config/sentry.jsx';

/**
 * Hook personalizado para el manejo de errores con Sentry
 * Proporciona funciones útiles para capturar errores y logs de manera consistente
 */
export const useSentryLogger = () => {
  
  // Función para capturar errores con contexto adicional
  const logError = useCallback((error, context = {}, userMessage = 'Ha ocurrido un error') => {
    console.error('Error capturado:', error);
    
    // Agregar información adicional al contexto
    const enrichedContext = {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
      ...context
    };
    
    // Capturar en Sentry
    captureError(error, enrichedContext);
    
    // Agregar breadcrumb
    addBreadcrumb(
      userMessage,
      'error',
      'error',
      { error: error.message, ...context }
    );
    
    return {
      error,
      context: enrichedContext,
      userMessage
    };
  }, []);

  // Función para capturar mensajes informativos
  const logInfo = useCallback((message, data = {}) => {
    console.info('Info:', message, data);
    
    captureMessage(message, 'info', data);
    addBreadcrumb(message, 'info', 'info', data);
  }, []);

  // Función para capturar advertencias
  const logWarning = useCallback((message, data = {}) => {
    console.warn('Warning:', message, data);
    
    captureMessage(message, 'warning', data);
    addBreadcrumb(message, 'warning', 'warning', data);
  }, []);

  // Función específica para errores de API
  const logApiError = useCallback((error, endpoint, method = 'GET', requestData = {}) => {
    const context = {
      api: {
        endpoint,
        method,
        requestData: JSON.stringify(requestData),
        status: error.status || 'unknown',
        statusText: error.statusText || 'unknown'
      }
    };
    
    return logError(error, context, `Error en API: ${endpoint}`);
  }, [logError]);

  // Función para errores de formularios
  const logFormError = useCallback((error, formName, formData = {}) => {
    const context = {
      form: {
        name: formName,
        data: JSON.stringify(formData)
      }
    };
    
    return logError(error, context, `Error en formulario: ${formName}`);
  }, [logError]);

  // Función para errores de navegación
  const logNavigationError = useCallback((error, route, params = {}) => {
    const context = {
      navigation: {
        route,
        params: JSON.stringify(params),
        referrer: document.referrer
      }
    };
    
    return logError(error, context, `Error de navegación: ${route}`);
  }, [logError]);

  // Función para capturar interacciones del usuario
  const logUserAction = useCallback((action, details = {}) => {
    addBreadcrumb(
      `Usuario realizó: ${action}`,
      'user',
      'info',
      details
    );
  }, []);

  // Función para errores de carga de datos
  const logDataError = useCallback((error, dataType, query = {}) => {
    const context = {
      data: {
        type: dataType,
        query: JSON.stringify(query)
      }
    };
    
    return logError(error, context, `Error cargando ${dataType}`);
  }, [logError]);

  return {
    logError,
    logInfo,
    logWarning,
    logApiError,
    logFormError,
    logNavigationError,
    logUserAction,
    logDataError
  };
};

export default useSentryLogger;