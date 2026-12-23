import React, { useState } from 'react';
import { useEmployees } from '../hooks/useEmployees';
import { EmployeeForm } from '../components/EmployeeForm';
import { HourlyRatesManager } from '../components/HourlyRatesManager';
import { Button } from '../components/ui/Button';
import { Card, LoadingSpinner, ErrorMessage } from '../components/ui/Layout';

export default function EmployeesView() {
  const { employees, loading, error, addEmployee, updateEmployee, deleteEmployee } = useEmployees();
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [activeTab, setActiveTab] = useState('employees'); // 'employees' o 'rates'

  const handleEdit = (employee) => {
    setEditingEmployee(employee);
    setIsFormVisible(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('¿Estás seguro de eliminar este empleado?')) {
      await deleteEmployee(id);
    }
  };

  const handleFormClose = () => {
    setIsFormVisible(false);
    setEditingEmployee(null);
  };

  const handleSelectEmployee = (employee) => {
    setSelectedEmployee(employee);
    setActiveTab('rates');
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4">
      {/* Tabs */}
      <div className="mb-6">
        <nav className="flex space-x-1 bg-gray-800 rounded-lg p-1">
          <button
            onClick={() => setActiveTab('employees')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'employees'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:text-white hover:bg-gray-700'
            }`}
          >
            Gestión de Empleados
          </button>
          <button
            onClick={() => setActiveTab('rates')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'rates'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:text-white hover:bg-gray-700'
            }`}
          >
            Tarifas por Hora
          </button>
        </nav>
      </div>

      <ErrorMessage message={error} className="mb-4" />

      {/* Contenido según la tab activa */}
      {activeTab === 'employees' && (
        <>
          <Card title="Gestión de Empleados" className="mb-6">
            <div className="flex justify-between items-center mb-4">
              <p className="text-gray-300">
                Total de empleados: {employees.length}
              </p>
              <Button 
                onClick={() => setIsFormVisible(true)}
                variant="primary"
              >
                Agregar Empleado
              </Button>
            </div>

            {employees.length === 0 ? (
              <p className="text-gray-400 text-center py-4">
                No hay empleados registrados.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-gray-600">
                  <thead>
                    <tr className="bg-gray-700">
                      <th className="border border-gray-600 p-3 text-left">Nombre</th>
                      <th className="border border-gray-600 p-3 text-left">Puesto</th>
                      <th className="border border-gray-600 p-3 text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map((employee) => (
                      <tr key={employee.id} className="hover:bg-gray-800">
                        <td className="border border-gray-600 p-3">{employee.name}</td>
                        <td className="border border-gray-600 p-3">{employee.role}</td>
                        <td className="border border-gray-600 p-3 text-center">
                          <div className="flex gap-2 justify-center">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleEdit(employee)}
                            >
                              Editar
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleSelectEmployee(employee)}
                            >
                              Tarifas
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleDelete(employee.id)}
                            >
                              Eliminar
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Formulario de empleado */}
          {isFormVisible && (
            <EmployeeForm
              employee={editingEmployee}
              onSave={editingEmployee ? updateEmployee : addEmployee}
              onCancel={handleFormClose}
            />
          )}
        </>
      )}

      {/* Tab de Tarifas por Hora */}
      {activeTab === 'rates' && (
        <>
          {/* Selector de empleado */}
          <Card title="Seleccionar Empleado" className="mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {employees.map((employee) => (
                <button
                  key={employee.id}
                  onClick={() => setSelectedEmployee(employee)}
                  className={`p-3 text-left border rounded-lg transition-colors ${
                    selectedEmployee?.id === employee.id
                      ? 'border-blue-500 bg-blue-900/20'
                      : 'border-gray-600 hover:border-gray-500 hover:bg-gray-800'
                  }`}
                >
                  <div className="font-medium">{employee.name}</div>
                  <div className="text-sm text-gray-400">
                    {employee.role}
                  </div>
                </button>
              ))}
            </div>
          </Card>

          {/* Gestión de tarifas */}
          <HourlyRatesManager 
            employeeId={selectedEmployee?.id}
            employeeName={selectedEmployee?.name}
          />
        </>
      )}
    </div>
  );
}
