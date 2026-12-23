import * as apiUsers from './api/usersApi.js';

/**
 * Servicio para gestión de usuarios (solo para administradores)
 */

// Obtener todos los usuarios registrados activos
export async function getAllUsers() {
  return apiUsers.getAllUsers();
}

// Actualizar contraseña de un usuario (solo administradores)
export async function updateUserPassword(userId, newPassword) {
  return apiUsers.updateUserPassword(userId, newPassword);
}

// Actualizar el rol de un usuario
export async function updateUserRole(userId, newRole) {
  return apiUsers.updateUserRole(userId, newRole);
}

// Desactivar/activar usuario
export async function toggleUserStatus(userId, isActive) {
  return apiUsers.toggleUserStatus(userId, isActive);
}

// Eliminar usuario (solo deshabilitar)
export async function deleteUser(userId) {
  return apiUsers.deleteUser(userId);
}

// Obtener estadísticas de usuarios
export async function getUserStats() {
  return apiUsers.getUserStats();
}