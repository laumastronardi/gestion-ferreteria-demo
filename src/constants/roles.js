// Roles y permisos de la aplicación

// Definición de roles
export const USER_ROLES = {
  ADMIN: 'admin',
  EMPLEADO: 'empleado'
};

// Definición de permisos por funcionalidad
export const PERMISSIONS = {
  // Gestión de empleados
  EMPLOYEES_VIEW: 'employees:view',
  EMPLOYEES_CREATE: 'employees:create',
  EMPLOYEES_EDIT: 'employees:edit',
  EMPLOYEES_DELETE: 'employees:delete',
  
  // Cálculo de sueldos
  SALARY_VIEW: 'salary:view',
  SALARY_CALCULATE: 'salary:calculate',
  SALARY_EXPORT: 'salary:export',
  
  // Facturas de proveedores (COMPRAS)
  SUPPLIERS_VIEW: 'suppliers:view',
  SUPPLIERS_CREATE: 'suppliers:create',
  SUPPLIERS_EDIT: 'suppliers:edit',
  SUPPLIERS_DELETE: 'suppliers:delete',
  SUPPLIERS_IMPORT: 'suppliers:import',
  SUPPLIERS_EXPORT: 'suppliers:export',
  
  // Ventas diarias
  SALES_VIEW: 'sales:view',
  SALES_CREATE: 'sales:create',
  SALES_EDIT: 'sales:edit',
  SALES_DELETE: 'sales:delete',
  SALES_IMPORT: 'sales:import',
  SALES_EXPORT: 'sales:export',
  
  // Journal contable
  JOURNAL_VIEW: 'journal:view',
  JOURNAL_CREATE: 'journal:create',
  JOURNAL_EDIT: 'journal:edit',
  JOURNAL_DELETE: 'journal:delete',
  
  // Balance y reportes
  BALANCE_VIEW: 'balance:view',
  BALANCE_CREATE: 'balance:create',
  BALANCE_EDIT: 'balance:edit',
  
  // Estadísticas y reportes
  STATS_VIEW: 'stats:view',
  STATS_EXPORT: 'stats:export',
  
  // Administración del sistema
  ADMIN_USERS: 'admin:users',
  ADMIN_SETTINGS: 'admin:settings',
  ADMIN_BACKUP: 'admin:backup',

  // Comprobantes fiscales (AFIP/ARCA)
  FISCAL_VIEW: 'fiscal:view'
};

// Mapeo de permisos por rol
export const ROLE_PERMISSIONS = {
  [USER_ROLES.ADMIN]: [
    // El admin tiene TODOS los permisos (ve todas las secciones)
    ...Object.values(PERMISSIONS)
  ],
  

  
  [USER_ROLES.EMPLEADO]: [
    // El empleado ve COMPRAS (facturas y proveedores)
    PERMISSIONS.SUPPLIERS_VIEW,
    PERMISSIONS.SUPPLIERS_CREATE,
    PERMISSIONS.SUPPLIERS_EDIT,
    PERMISSIONS.SUPPLIERS_DELETE,
    PERMISSIONS.SUPPLIERS_IMPORT,
    PERMISSIONS.SUPPLIERS_EXPORT
  ]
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