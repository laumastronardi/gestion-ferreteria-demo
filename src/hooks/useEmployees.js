import { useState, useEffect } from 'react';
import { getEmployees, createEmployee, updateEmployee, deleteEmployee } from '../services/employeesApi';

export function useEmployees() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadEmployees = async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await getEmployees();
      setEmployees(Array.isArray(list) ? list : (list.employees || []));
    } catch (err) {
      setError(err.message);
      console.error('Error al cargar empleados:', err);
    } finally {
      setLoading(false);
    }
  };

  const saveEmployee = async (employeeData) => {
    try {
      setLoading(true);
      setError(null);
      await createEmployee(employeeData);
      await loadEmployees();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateEmployeeData = async (id, employeeData) => {
    try {
      setLoading(true);
      setError(null);
      await updateEmployee(id, employeeData);
      await loadEmployees();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const removeEmployee = async (id) => {
    try {
      setLoading(true);
      setError(null);
      await deleteEmployee(id);
      await loadEmployees();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, []);

  return {
    employees,
    loading,
    error,
    loadEmployees,
    addEmployee: saveEmployee,
    updateEmployee: updateEmployeeData,
    deleteEmployee: removeEmployee
  };
}
