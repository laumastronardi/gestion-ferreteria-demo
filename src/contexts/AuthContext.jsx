import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, setAuthToken, setSessionExpiredHandler } from '../api/client';
import { USER_ROLES, hasPermission, getRolePermissions } from '../constants/roles';
import { setUser as setSentryUser, addBreadcrumb } from '../config/sentry.jsx';

// Crear el contexto
const AuthContext = createContext({});

// Hook personalizado para usar el contexto
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
};

// Proveedor del contexto de autenticación
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Verificar sesión al cargar la aplicación (usando localStorage)
  useEffect(() => {
    const initAuth = async () => {
      try {
        const savedUser = localStorage.getItem('gestion-demo-user');
        const savedProfile = localStorage.getItem('gestion-demo-profile');
        const savedToken = localStorage.getItem('gestion-demo-token');

        if (savedUser && savedProfile && savedToken) {
          setUser(JSON.parse(savedUser));
          setUserProfile(JSON.parse(savedProfile));
        }
      } catch (error) {
        console.error('Error inicializando autenticación:', error);
        localStorage.removeItem('gestion-demo-user');
        localStorage.removeItem('gestion-demo-profile');
        setAuthToken(null);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  // Sesión vencida: se borra lo guardado y ProtectedRoute muestra el login en la misma dirección,
  // así que al ingresar de nuevo se vuelve a la pantalla donde estaba.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAuthToken(null);
      localStorage.removeItem('gestion-demo-user');
      localStorage.removeItem('gestion-demo-profile');
      setSentryUser(null);
      setUser(null);
      setUserProfile(null);
      setError('Tu sesión venció. Ingresá de nuevo para seguir.');
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  // Función de login
  const login = async (email, password) => {
    try {
      setLoading(true);
      setError(null);

      const res = await api.post('/auth/login', { email, password });
      if (!res.success) {
        setError(res.error || 'Credenciales inválidas');
        return { success: false, error: res.error };
      }
      const { token, user: authUser, userProfile: profile } = res;
      setAuthToken(token);
      setUser(authUser);
      setUserProfile(profile);
      setSentryUser({ id: profile.id, email: profile.email, username: profile.full_name });
      addBreadcrumb(`Usuario ${profile.email} inició sesión`, 'auth', 'info', { role: profile.role });
      localStorage.setItem('gestion-demo-user', JSON.stringify(authUser));
      localStorage.setItem('gestion-demo-profile', JSON.stringify(profile));
      return { success: true, user: authUser };
    } catch (err) {
      const errorMsg = err.message || 'Error inesperado durante el login';
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  // Función de logout
  const logout = async () => {
    try {
      setLoading(true);
      addBreadcrumb(`Usuario ${user?.email || 'desconocido'} cerró sesión`, 'auth', 'info');
      setSentryUser(null);
      setAuthToken(null);
      localStorage.removeItem('gestion-demo-user');
      localStorage.removeItem('gestion-demo-profile');
      setUser(null);
      setUserProfile(null);
      return { success: true };
    } catch (err) {
      console.error('Error durante logout:', err);
      localStorage.removeItem('gestion-demo-user');
      localStorage.removeItem('gestion-demo-profile');
      setAuthToken(null);
      setUser(null);
      setUserProfile(null);
      return { success: true, warning: 'Sesión cerrada localmente' };
    } finally {
      setLoading(false);
    }
  };

  // Función para registrar un nuevo usuario (solo admins)
  const register = async (email, password, fullName, role = USER_ROLES.EMPLEADO) => {
    try {
      setLoading(true);
      setError(null);
      if (!canPerform('admin:users')) {
        return { success: false, error: 'No tienes permisos para crear usuarios' };
      }

      const res = await api.post('/auth/register', { email, password, fullName, role });
      if (!res.success) return { success: false, error: res.error };
      return { success: true, user: res.user };
    } catch (err) {
      setError(err.message || 'Error inesperado durante el registro');
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Función para verificar permisos
  const canPerform = (permission) => {
    if (!userProfile?.role) return false;
    return hasPermission(userProfile.role, permission);
  };

  // Función para verificir si puede acceder a múltiples permisos
  const canAccessAny = (permissions) => {
    if (!userProfile?.role) return false;
    if (!Array.isArray(permissions)) permissions = [permissions];
    return permissions.some(permission => hasPermission(userProfile.role, permission));
  };

  // Obtener información del usuario actual
  const getCurrentUser = () => {
    return {
      id: user?.id,
      email: user?.email,
      fullName: userProfile?.full_name,
      role: userProfile?.role,
      isActive: userProfile?.is_active,
      permissions: userProfile?.role ? getRolePermissions(userProfile.role) : []
    };
  };

  // Verificar si el usuario está autenticado
  const isAuthenticated = () => {
    return !!(user && userProfile && userProfile.is_active);
  };

  // Verificar si el usuario es admin
  const isAdmin = () => {
    return userProfile?.role === USER_ROLES.ADMIN;
  };

  // Verificar si el usuario es empleado
  const isEmpleado = () => {
    return userProfile?.role === USER_ROLES.EMPLEADO;
  };

  const value = {
    // Estado
    user,
    userProfile,
    loading,
    error,
    
    // Funciones de autenticación
    login,
    logout,
    register,
    
    // Funciones de autorización
    canPerform,
    canAccessAny,
    isAuthenticated,
    isAdmin,
    isEmpleado,
    
    // Información del usuario
    getCurrentUser,
    
    // Utilidades
    setError
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
