// src/services/employeesApi.js
import * as apiEmployees from './api/employeesApi.js';

export async function getEmployees() {
  return apiEmployees.getEmployees();
}

export async function createEmployee(emp) {
  return apiEmployees.createEmployee(emp);
}

export async function updateEmployee(id, emp) {
  return apiEmployees.updateEmployee(id, emp);
}

export async function deleteEmployee(id) {
  return apiEmployees.deleteEmployee(id);
}
