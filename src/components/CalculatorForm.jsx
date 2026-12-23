import React, { useEffect } from 'react';
import { useEmployees } from '../hooks/useEmployees';
import { useHourlyRates } from '../hooks/useHourlyRates';
import { FormField, SelectField, TextAreaField } from './ui/FormFields';
import { Button } from './ui/Button';
import { Card, LoadingSpinner, ErrorMessage } from './ui/Layout';
import { ExpenseManager } from './ExpenseManager';
import { MONTHS } from '../constants';

export default function CalculatorForm({
  formData,
  hourlyRateData,
  expenses,
  onUpdateField,
  onUpdateEmployee,
  onUpdateHourlyRateData,
  onAddExpense,
  onRemoveExpense,
  onCalculate
}) {
  const { employees, loading, error } = useEmployees();
  const { getEffectiveRate } = useHourlyRates(formData.employeeId);

  const handleEmployeeSelect = async (e) => {
    const employeeName = e.target.value;
    const selectedEmployee = employees.find(emp => emp.name === employeeName);
    
    if (selectedEmployee) {
      onUpdateEmployee(employeeName, selectedEmployee.id);
      
      // Obtener la tarifa efectiva para el mes/año actual del formulario
      try {
        const rateData = await getEffectiveRate(formData.month, formData.year);
        onUpdateHourlyRateData(rateData);
      } catch (error) {
        console.error('Error al obtener tarifa:', error);
      }
    } else {
      onUpdateEmployee('', null);
      onUpdateHourlyRateData({ baseRate: 0, finalRate: 0, overtimeRate: 0 });
    }
  };

  // Actualizar tarifa cuando cambia el mes o año
  useEffect(() => {
    if (formData.employeeId && formData.month && formData.year) {
      const updateRate = async () => {
        try {
          const monthNumber = MONTHS.indexOf(formData.month) + 1;
          if (monthNumber > 0) { // Asegurar que el mes es válido
            const rateData = await getEffectiveRate(formData.month, formData.year);
            onUpdateHourlyRateData(rateData);
          }
        } catch (error) {
          console.error('Error al actualizar tarifa:', error);
          // En caso de error, establecer valores por defecto
          onUpdateHourlyRateData({ baseRate: 0, finalRate: 0, overtimeRate: 0 });
        }
      };
      updateRate();
    }
  }, [formData.month, formData.year, formData.employeeId]); // Removed functions from dependencies

  const yearOptions = Array.from(
    { length: 10 }, 
    (_, i) => {
      const year = new Date().getFullYear() - 5 + i;
      return year.toString();
    }
  );

  if (loading) {
    return (
      <Card title="Calculadora de Salario" className="max-w-xl mx-auto">
        <div className="flex justify-center">
          <LoadingSpinner />
        </div>
      </Card>
    );
  }

  return (
    <Card title="Calculadora de Salario" className="max-w-xl mx-auto no-print">
      <form onSubmit={(e) => { e.preventDefault(); onCalculate(); }}>
        <ErrorMessage message={error} className="mb-4" />
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Selección de empleado */}
          <div className="md:col-span-2">
            <SelectField
              label="Empleado"
              id="employee-select"
              value={formData.employeeName}
              onChange={handleEmployeeSelect}
              options={employees.map(emp => ({
                value: emp.name,
                label: emp.name
              }))}
              placeholder="-- Selecciona un empleado --"
              required
            />
            {formData.employeeName && (
              <div className="text-sm text-gray-400 mt-1 space-y-1">
                <div className="font-semibold">Valor por hora: ${(Number(hourlyRateData?.finalRate) || 0).toFixed(2)}</div>
              </div>
            )}
          </div>

          {/* Mes y Año */}
          <SelectField
            label="Mes"
            id="month-select"
            value={formData.month}
            onChange={(e) => onUpdateField('month', e.target.value)}
            options={MONTHS}
            required
          />
          
          <SelectField
            label="Año"
            id="year-select"
            value={formData.year.toString()}
            onChange={(e) => onUpdateField('year', parseInt(e.target.value))}
            options={yearOptions}
            required
          />

          {/* Horas trabajadas, extras y fines */}
          <FormField
            label="Horas Trabajadas"
            id="hours-worked"
            type="number"
            value={formData.hoursWorked}
            onChange={(e) => onUpdateField('hoursWorked', e.target.value)}
            placeholder="0"
            min="0"
            required
          />

          <FormField
            label="Horas Extras"
            id="overtime-hours"
            type="number"
            value={formData.overtimeHours}
            onChange={(e) => onUpdateField('overtimeHours', e.target.value)}
            placeholder="0"
            min="0"
            step="0.01"
          />

          <FormField
            label="Días Domingos"
            id="sunday-hours"
            type="number"
            value={formData.sundayHours}
            onChange={(e) => onUpdateField('sundayHours', e.target.value)}
            placeholder="0"
            min="0"
          />

          <FormField
            label="Días Feriados"
            id="holiday-hours"
            type="number"
            value={formData.holidayHours}
            onChange={(e) => onUpdateField('holidayHours', e.target.value)}
            placeholder="0"
            min="0"
          />

          <FormField
            label="Adelantos"
            id="advances"
            type="number"
            value={formData.advances}
            onChange={(e) => onUpdateField('advances', e.target.value)}
            placeholder="0.00"
            min="0"
            step="0.01"
          />

          {/* Comentarios */}
          <div className="md:col-span-2">
            <TextAreaField
              label="Comentarios"
              id="comments"
              value={formData.comments}
              onChange={(e) => onUpdateField('comments', e.target.value)}
              placeholder="Comentarios adicionales..."
              rows={3}
            />
          </div>
        </div>

        {/* Gestor de gastos extras */}
        <div className="mt-6">
          <ExpenseManager
            expenses={expenses}
            onAddExpense={onAddExpense}
            onRemoveExpense={onRemoveExpense}
          />
        </div>

        {/* Botón de cálculo */}
        <div className="mt-6">
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={!formData.employeeName || !formData.hoursWorked || !(Number(hourlyRateData?.finalRate) || 0)}
          >
            Calcular Salario
          </Button>
        </div>
      </form>
    </Card>
  );
}
