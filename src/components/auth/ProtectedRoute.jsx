import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { LoadingSpinner } from '../ui/Layout';
import LoginForm from './LoginForm';

// Componente para proteger rutas que requieren autenticación
const ProtectedRoute = ({ 
  children, 
  requiredPermissions = [], 
  permission = null, // Para compatibilidad con uso singular
  requireAdmin = false,
  redirectTo = null 
}) => {
  const { isAuthenticated, canPerform, canAccessAny, loading, userProfile, isAdmin } = useAuth();

  // Construir la lista de permisos requeridos
  let permissionsToCheck = [...requiredPermissions];
  if (permission) {
    permissionsToCheck.push(permission);
  }
  if (requireAdmin) {
    permissionsToCheck.push('admin:users'); // Permiso admin básico
  }

  // Mostrar loading mientras se verifica la autenticación
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <LoadingSpinner size="lg" />
          <p className="mt-4 text-gray-600 dark:text-gray-400">
            Verificando autenticación...
          </p>
        </div>
      </div>
    );
  }

  // Si no está autenticado, mostrar formulario de login
  if (!isAuthenticated()) {
    return <LoginForm />;
  }

  // Si el usuario no está activo, mostrar mensaje
  if (!userProfile?.is_active) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="max-w-md w-full text-center">
          <div className="bg-white dark:bg-gray-800 shadow-md rounded-lg p-8">
            <div className="flex items-center justify-center w-16 h-16 mx-auto bg-red-100 dark:bg-red-900/30 rounded-full mb-4">
              <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.96-.833-2.73 0L3.084 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              Cuenta Desactivada
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Tu cuenta ha sido desactivada. Contacta al administrador del sistema para más información.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              Recargar Página
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Si se requieren permisos específicos, verificarlos
  if (permissionsToCheck.length > 0) {
    // Si se requiere admin, verificar role de admin primero
    if (requireAdmin && !isAdmin()) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
          <div className="max-w-md w-full text-center">
            <div className="bg-white dark:bg-gray-800 shadow-md rounded-lg p-8">
              <div className="flex items-center justify-center w-16 h-16 mx-auto bg-red-100 dark:bg-red-900/30 rounded-full mb-4">
                <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.96-.833-2.73 0L3.084 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                Acceso de Administrador Requerido
              </h2>
              <p className="text-gray-600 dark:text-gray-400 mb-6">
                Esta sección requiere permisos de administrador. Contacta al administrador del sistema.
              </p>
              <div className="space-y-3">
                <button
                  onClick={() => window.history.back()}
                  className="w-full inline-flex items-center justify-center px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  Volver Atrás
                </button>
                <button
                  onClick={() => window.location.href = '/'}
                  className="w-full inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  Ir al Inicio
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    
    // Verificar permisos específicos
    const hasPermission = permission ? canPerform(permission) : canAccessAny(permissionsToCheck);
    if (!hasPermission) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="max-w-md w-full text-center">
          <div className="bg-white dark:bg-gray-800 shadow-md rounded-lg p-8">
            <div className="flex items-center justify-center w-16 h-16 mx-auto bg-yellow-100 dark:bg-yellow-900/30 rounded-full mb-4">
              <svg className="w-8 h-8 text-yellow-600 dark:text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 0h12a2 2 0 002-2V7a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 11V7a2 2 0 114 0v4" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              Acceso Denegado
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              No tienes permisos para acceder a esta sección. Contacta al administrador si crees que esto es un error.
            </p>
            <div className="space-y-3">
              <button
                onClick={() => window.history.back()}
                className="w-full inline-flex items-center justify-center px-4 py-2 border border-gray-300 dark:border-gray-600 text-sm font-medium rounded-md text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Volver Atrás
              </button>
              <button
                onClick={() => window.location.href = '/'}
                className="w-full inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Ir al Inicio
              </button>
            </div>
          </div>
        </div>
      </div>
    );
    }
  }

  // Si todo está bien, renderizar el contenido protegido
  return children;
};

// Componente específico para rutas que requieren role de admin
export const AdminRoute = ({ children }) => {
  return (
    <ProtectedRoute requiredPermissions={['admin:users', 'admin:settings']}>
      {children}
    </ProtectedRoute>
  );
};

// Componente específico para rutas que requieren role de contador o admin
export const ContadorRoute = ({ children }) => {
  return (
    <ProtectedRoute requiredPermissions={['suppliers:view', 'sales:view', 'journal:view']}>
      {children}
    </ProtectedRoute>
  );
};

// Componente para rutas que solo requieren estar logueado
export const AuthenticatedRoute = ({ children }) => {
  return (
    <ProtectedRoute>
      {children}
    </ProtectedRoute>
  );
};

export default ProtectedRoute;