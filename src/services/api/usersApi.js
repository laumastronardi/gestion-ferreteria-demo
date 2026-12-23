import { api } from '../../api/client.js';

export async function getAllUsers() {
  try {
    const res = await api.get('/users');
    return res.success !== false ? { success: true, data: res.data || res } : { success: false, error: res.error };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export async function updateUserRole(userId, newRole) {
  try {
    const res = await api.put(`/users/${userId}/role`, { role: newRole });
    return res.success !== false ? { success: true, data: res.data } : { success: false, error: res.error };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export async function updateUserPassword(userId, newPassword) {
  try {
    const res = await api.put(`/users/${userId}/password`, { newPassword });
    return res.success !== false ? { success: true, data: res.data } : { success: false, error: res.error };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export async function toggleUserStatus(userId, isActive) {
  try {
    const res = await api.put(`/users/${userId}/status`, { isActive });
    return res.success !== false ? { success: true, data: res.data } : { success: false, error: res.error };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export async function deleteUser(userId) {
  try {
    const res = await api.delete(`/users/${userId}`);
    return res.success !== false ? { success: true, data: res.data } : { success: false, error: res.error };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

export async function getUserStats() {
  try {
    const res = await api.get('/users/stats');
    return res.success !== false ? { success: true, data: res.data } : { success: false, error: res.error };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
