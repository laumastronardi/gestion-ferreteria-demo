import { api } from '../../api/client.js';

export async function getEmployees() {
  return api.get('/employees');
}

export async function createEmployee(emp) {
  return api.post('/employees', { name: emp.name, role: emp.role });
}

export async function updateEmployee(id, emp) {
  return api.put(`/employees/${id}`, emp);
}

export async function deleteEmployee(id) {
  return api.delete(`/employees/${id}`);
}
