import * as Sentry from "@sentry/react";
import React from "react";

// Configuración de Sentry
export const initSentry = () => {
  Sentry.init({
    // Reemplaza con tu DSN de Sentry (lo obtienes al crear un proyecto en sentry.io)
    dsn: import.meta.env.VITE_SENTRY_DSN || "",
    
    // Configuración del entorno
    environment: import.meta.env.MODE || 'development',
    
    // Integración con React Router para tracking de navegación
    integrations: [
      Sentry.browserTracingIntegration(),
    ],
    
    // Performance Monitoring
    tracesSampleRate: import.meta.env.MODE === 'production' ? 0.1 : 0, // Deshabilitado en desarrollo
    
    // Captura de errores no manejados
    beforeSend(event) {
      // Solo procesar errores reales, no logs de tracing
      if (event.level === 'error' || event.level === 'fatal') {
        return event;
      }
      // No enviar eventos de tracing/performance en desarrollo
      return import.meta.env.MODE === 'production' ? event : null;
    },
    
    // Configuración adicional
    release: import.meta.env.VITE_APP_VERSION || '1.0.0',
    debug: false, // Deshabilitado para evitar logs en consola
    
    // Configurar contexto inicial
    initialScope: {
      tags: {
        component: 'gestion_demo'
      },
    },
  });
};

// Hook personalizado para capturar errores de React
export const withSentryErrorBoundary = (Component) => {
  return Sentry.withErrorBoundary(Component, {
    fallback: ({ error, resetError }) => (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full bg-white shadow-lg rounded-lg p-6">
          <div className="flex items-center mb-4">
            <div className="flex-shrink-0">
              <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-medium text-gray-900">
                Oops! Algo salió mal
              </h3>
            </div>
          </div>
          
          <div className="text-sm text-gray-600 mb-4">
            Ha ocurrido un error inesperado. El equipo técnico ha sido notificado automáticamente.
          </div>
          
          {import.meta.env.MODE === 'development' && (
            <details className="mb-4">
              <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-700">
                Detalles del error (solo en desarrollo)
              </summary>
              <pre className="mt-2 text-xs bg-gray-100 p-2 rounded overflow-auto max-h-32">
                {error.toString()}
              </pre>
            </details>
          )}
          
          <div className="flex space-x-3">
            <button
              onClick={resetError}
              className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Intentar de nuevo
            </button>
            <button
              onClick={() => window.location.href = '/'}
              className="flex-1 bg-gray-300 text-gray-700 px-4 py-2 rounded-md text-sm font-medium hover:bg-gray-400 transition-colors"
            >
              Ir al inicio
            </button>
          </div>
        </div>
      </div>
    ),
    beforeCapture: (scope, error) => {
      scope.setTag('errorBoundary', true);
      scope.setLevel('error');
    },
  });
};

// Función para capturar errores manualmente
export const captureError = (error, context = {}) => {
  Sentry.withScope((scope) => {
    Object.keys(context).forEach(key => {
      scope.setContext(key, context[key]);
    });
    Sentry.captureException(error);
  });
};

// Función para capturar mensajes de log
export const captureMessage = (message, level = 'info', context = {}) => {
  Sentry.withScope((scope) => {
    Object.keys(context).forEach(key => {
      scope.setContext(key, context[key]);
    });
    Sentry.captureMessage(message, level);
  });
};

// Función para configurar el usuario
export const setUser = (user) => {
  if (user === null) {
    // Limpiar usuario en Sentry cuando se pasa null
    Sentry.setUser(null);
    return;
  }
  
  Sentry.setUser({
    id: user.id,
    email: user.email,
    username: user.username || user.full_name,
  });
};

// Función para agregar contexto adicional
export const addBreadcrumb = (message, category = 'custom', level = 'info', data = {}) => {
  Sentry.addBreadcrumb({
    message,
    category,
    level,
    data,
    timestamp: Date.now() / 1000,
  });
};

export default Sentry;
