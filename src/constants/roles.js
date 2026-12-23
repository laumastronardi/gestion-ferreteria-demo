// Roles y permisos de la aplicación

export const USER_ROLES = {
  ADMIN: 'admin',
  EMPLEADO: 'empleado'
};

export const PERMISSIONS = {
  // Ventas sincronizadas desde Clover
  SALES_VIEW: 'sales:view',
  // Cuentas corrientes: clientes, presupuestos, facturas y cobros
  ACCOUNTS_VIEW: 'accounts:view',
  ACCOUNTS_EDIT: 'accounts:edit',
  // Administración
  ADMIN_USERS: 'admin:users',
  ADMIN_BACKUP: 'admin:backup'
};

export const ROLE_PERMISSIONS = {
  [USER_ROLES.ADMIN]: Object.values(PERMISSIONS),
  [USER_ROLES.EMPLEADO]: [PERMISSIONS.ACCOUNTS_VIEW, PERMISSIONS.ACCOUNTS_EDIT]
};

// Etiquetas para mostrar en la interfaz
export const ROLE_LABELS = {
  [USER_ROLES.ADMIN]: 'Administrador',
  [USER_ROLES.EMPLEADO]: 'Empleado'
};

// Función helper para verificar si un rol tiene un permiso específico
export const hasPermission = (userRole, permission) => {
  if (!userRole || !permission) return false;
  const rolePermissions = ROLE_PERMISSIONS[userRole] || [];
  return rolePermissions.includes(permission);
};

// Función helper para obtener todos los permisos de un rol
export const getRolePermissions = (userRole) => {
  return ROLE_PERMISSIONS[userRole] || [];
};

// Función helper para verificar si un usuario puede acceder a una vista
export const canAccessView = (userRole, viewPermissions) => {
  if (!userRole || !viewPermissions) return false;
  if (!Array.isArray(viewPermissions)) viewPermissions = [viewPermissions];
  
  const rolePermissions = getRolePermissions(userRole);
  return viewPermissions.some(permission => rolePermissions.includes(permission));
};
