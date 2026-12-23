import React, { useState, useEffect } from 'react';
import { FormField } from './ui/FormFields';
import { Button } from './ui/Button';
import { Card, ErrorMessage } from './ui/Layout';

export function EmployeeForm({ employee, onSave, onCancel }) {
  const [formData, setFormData] = useState({
    name: '',
    role: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (employee) {
      setFormData({
        name: employee.name || '',
        role: employee.role || ''
      });
    } else {
      setFormData({
        name: '',
        role: ''
      });
    }
  }, [employee]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (employee) {
        await onSave(employee.id, formData);
      } else {
        await onSave(formData);
      }
      onCancel(); // Cerrar formulario después de guardar
    } catch (err) {
      console.error('Error al guardar empleado:', err);
      setError('Error al guardar el empleado');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const isValid = formData.name.trim() && 
                  formData.role.trim();

  return (
    <Card 
      title={employee ? 'Editar Empleado' : 'Nuevo Empleado'}
      className="max-w-md mx-auto"
    >
      <form onSubmit={handleSubmit}>
        <ErrorMessage message={error} className="mb-4" />
        
        <div className="space-y-4">
          <FormField
            label="Nombre Completo"
            id="name"
            value={formData.name}
            onChange={(e) => handleChange('name', e.target.value)}
            placeholder="Ej: Juan Pérez"
            required
          />

          <FormField
            label="Puesto de Trabajo"
            id="role"
            value={formData.role}
            onChange={(e) => handleChange('role', e.target.value)}
            placeholder="Ej: Desarrollador, Diseñador, etc."
            required
          />
        </div>

        <div className="flex gap-2 mt-6">
          <Button
            type="submit"
            variant="primary"
            className="flex-1"
            disabled={!isValid || loading}
          >
            {loading ? 'Guardando...' : (employee ? 'Actualizar' : 'Crear')}
          </Button>
          
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onCancel}
            disabled={loading}
          >
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}
