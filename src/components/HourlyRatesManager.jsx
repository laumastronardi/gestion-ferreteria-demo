import React, { useState } from 'react';
import { useHourlyRates } from '../hooks/useHourlyRates';
import { FormField, SelectField } from './ui/FormFields';
import { Button } from './ui/Button';
import { Card, LoadingSpinner, ErrorMessage } from './ui/Layout';
import { MONTHS } from '../constants';
import { formatCurrency } from '../utils/salary';
import { formatDateDisplay } from '../utils/dateTime';

export function HourlyRatesManager({ employeeId, employeeName }) {
  const { hourlyRates, loading, error, saveHourlyRate, updateRate, removeRate } = useHourlyRates(employeeId);
  
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    base_hourly_rate: '',
    overtime_hourly_rate: '',
    effective_from_month: new Date().getMonth() + 1,
    effective_from_year: new Date().getFullYear()
  });

  const resetForm = () => {
    setFormData({
      base_hourly_rate: '',
      overtime_hourly_rate: '',
      effective_from_month: new Date().getMonth() + 1,
      effective_from_year: new Date().getFullYear()
    });
    setIsEditing(false);
    setEditingId(null);
  };

  const handleEdit = (rate) => {
    setFormData({
      base_hourly_rate: rate.base_hourly_rate,
      overtime_hourly_rate: rate.overtime_hourly_rate || rate.base_hourly_rate * 1.5,
      effective_from_month: rate.effective_from_month,
      effective_from_year: rate.effective_from_year
    });
    setEditingId(rate.id);
    setIsEditing(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const rateData = {
        base_hourly_rate: parseFloat(formData.base_hourly_rate),
        overtime_hourly_rate: parseFloat(formData.overtime_hourly_rate),
        effective_from_month: parseInt(formData.effective_from_month),
        effective_from_year: parseInt(formData.effective_from_year)
      };

      if (editingId) {
        await updateRate(editingId, rateData);
      } else {
        await saveHourlyRate(rateData);
      }
      
      resetForm();
    } catch (error) {
      console.error('Error al guardar tarifa:', error);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('¿Estás seguro de eliminar esta tarifa?')) {
      try {
        await removeRate(id);
      } catch (error) {
        console.error('Error al eliminar tarifa:', error);
      }
    }
  };

  const yearOptions = Array.from(
    { length: 10 }, 
    (_, i) => {
      const year = new Date().getFullYear() - 2 + i;
      return year.toString();
    }
  );

  if (!employeeId) {
    return (
      <Card title="Gestión de Tarifas por Hora" className="max-w-4xl mx-auto">
        <p className="text-gray-400">Selecciona un empleado para gestionar sus tarifas.</p>
      </Card>
    );
  }

  return (
    <Card title={`Tarifas por Hora - ${employeeName}`} className="max-w-4xl mx-auto">
      <ErrorMessage message={error} className="mb-4" />
      
      {/* Formulario para agregar/editar tarifa */}
      <form onSubmit={handleSubmit} className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
          <FormField
            label="Valor Base por Hora"
            id="base-hourly-rate"
            type="number"
            value={formData.base_hourly_rate}
            onChange={(e) => setFormData(prev => ({ ...prev, base_hourly_rate: e.target.value }))}
            placeholder="0.00"
            min="0"
            step="0.01"
            required
          />
          
          <FormField
            label="Valor Horas Extras"
            id="overtime-hourly-rate"
            type="number"
            value={formData.overtime_hourly_rate}
            onChange={(e) => setFormData(prev => ({ ...prev, overtime_hourly_rate: e.target.value }))}
            placeholder="0.00"
            min="0"
            step="0.01"
            required
          />
          
          <SelectField
            label="Mes Efectivo"
            id="effective-month"
            value={formData.effective_from_month}
            onChange={(e) => setFormData(prev => ({ ...prev, effective_from_month: parseInt(e.target.value) }))}
            options={MONTHS.map((month, index) => ({
              value: index + 1,
              label: month
            }))}
            required
          />
          
          <SelectField
            label="Año Efectivo"
            id="effective-year"
            value={formData.effective_from_year}
            onChange={(e) => setFormData(prev => ({ ...prev, effective_from_year: parseInt(e.target.value) }))}
            options={yearOptions}
            required
          />
        </div>
        
        {/* Botones en una fila separada */}
        <div className="flex gap-2 justify-start">
          <Button
            type="submit"
            variant="primary"
            disabled={loading}
          >
            {editingId ? 'Actualizar' : 'Agregar'}
          </Button>
          
          {isEditing && (
            <Button
              type="button"
              variant="outline"
              onClick={resetForm}
            >
              Cancelar
            </Button>
          )}
        </div>
      </form>

      {/* Lista de tarifas */}
      {loading && (
        <div className="flex justify-center py-4">
          <LoadingSpinner />
        </div>
      )}

      {!loading && hourlyRates.length === 0 && (
        <p className="text-gray-400 text-center py-4">
          No hay tarifas registradas para este empleado.
        </p>
      )}

      {!loading && hourlyRates.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-gray-600">
            <thead>
              <tr className="bg-gray-700">
                <th className="border border-gray-600 p-3 text-left">Valor Base</th>
                <th className="border border-gray-600 p-3 text-left">Valor Horas Extras</th>
                <th className="border border-gray-600 p-3 text-left">Período Efectivo</th>
                <th className="border border-gray-600 p-3 text-left">Creado</th>
                <th className="border border-gray-600 p-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {hourlyRates.map((rate) => (
                <tr key={rate.id} className="hover:bg-gray-800">
                  <td className="border border-gray-600 p-3">
                    {formatCurrency(rate.base_hourly_rate)}
                  </td>
                  <td className="border border-gray-600 p-3">
                    {formatCurrency(rate.overtime_hourly_rate)}
                  </td>
                  <td className="border border-gray-600 p-3">
                    {MONTHS[rate.effective_from_month - 1]} {rate.effective_from_year}
                  </td>
                  <td className="border border-gray-600 p-3">
                    {formatDateDisplay(rate.created_at)}
                  </td>
                  <td className="border border-gray-600 p-3 text-center">
                    <div className="flex gap-2 justify-center">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(rate)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleDelete(rate.id)}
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
  );
}
