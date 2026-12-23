import React, { useState, useEffect } from 'react';
import CalculatorForm from '../components/CalculatorForm';
import Recibo from '../components/Recibo';
import { ExportButtons } from '../components/ExportButtons';
import { ReceiptHistory } from '../components/ReceiptHistory';
import { useSalaryForm } from '../hooks/useSalaryForm';
import { useReceipts } from '../hooks/useReceipts';
import { generateSalarySummary } from '../utils/salary';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Layout';
import { safeParseFloat } from '../utils/formatters';
import { APP_CONFIG } from '../constants';

export default function SalaryView() {
  const {
    formData,
    hourlyRateData,
    expenses,
    updateField,
    updateEmployee,
    updateHourlyRateData,
    addExpense,
    removeExpense,
    setAllExpenses,
    resetForm
  } = useSalaryForm();

  const { 
    saveReceiptData, 
    updateReceiptData, 
    checkReceiptExistsData,
    loading: savingReceipt, 
    error: saveError 
  } = useReceipts();
  const [summary, setSummary] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [editingReceipt, setEditingReceipt] = useState(null);

  // Efecto para cargar recibo desde vista general
  useEffect(() => {
    const receiptToEdit = localStorage.getItem('editingReceipt');
    if (receiptToEdit) {
      try {
        const receipt = JSON.parse(receiptToEdit);
        handleEditReceiptFromHistory(receipt);
        localStorage.removeItem('editingReceipt'); // Limpiar después de usar
      } catch (error) {
        console.error('Error al cargar recibo para editar:', error);
        localStorage.removeItem('editingReceipt');
      }
    }
  }, []);

  const handleCalculate = () => {
    try {
      const calculatedSummary = generateSalarySummary({
        formData,
        hourlyRateData,
        expenses
      });
      setSummary(calculatedSummary);
    } catch (error) {
      console.error('Error al calcular salario:', error);
      // Aquí podrías mostrar un mensaje de error al usuario
    }
  };

  const handleSaveOrUpdateReceipt = async () => {
    if (!summary || !formData.employeeId) {
      setSaveMessage({
        type: 'error',
        text: 'No hay datos suficientes para guardar el recibo. Asegúrate de haber seleccionado un empleado y calculado el salario.'
      });
      return;
    }

    try {
      setSaveMessage(null);

      // Validación preventiva: verificar si ya existe un recibo
      if (!editingReceipt) {
        const exists = await checkReceiptExistsData(formData.employeeId, formData.month, formData.year);
        if (exists) {
          setSaveMessage({
            type: 'error',
            text: `Ya existe un recibo para ${formData.employeeName} en ${formData.month} ${formData.year}. Solo se permite un recibo por empleado por mes.`
          });
          setTimeout(() => setSaveMessage(null), 5000);
          return;
        }
      }

      const receiptData = {
        employeeId: formData.employeeId,
        employeeName: formData.employeeName,
        month: formData.month,
        year: formData.year,
        hourlyRateData,
        ...summary
      };

      if (editingReceipt) {
        // Actualizar recibo existente
        await updateReceiptData(editingReceipt.id, receiptData);
        setSaveMessage({
          type: 'success',
          text: 'Recibo actualizado exitosamente'
        });
        setEditingReceipt(null);
      } else {
        // Crear nuevo recibo
        await saveReceiptData(receiptData);
        setSaveMessage({
          type: 'success',
          text: 'Recibo guardado exitosamente en la base de datos'
        });
      }

      // Ocultar mensaje después de 3 segundos
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (error) {
      console.error('Error al guardar/actualizar recibo:', error);
      
      // Mostrar mensaje específico según el tipo de error
      let errorMessage = `Error al ${editingReceipt ? 'actualizar' : 'guardar'} el recibo: `;
      
      if (error.message.includes('Ya existe un recibo')) {
        errorMessage = error.message; // Usar el mensaje específico de validación
      } else {
        errorMessage += error.message;
      }

      setSaveMessage({
        type: 'error',
        text: errorMessage
      });

      // Mantener el mensaje de error por más tiempo para que el usuario pueda leerlo
      setTimeout(() => setSaveMessage(null), 5000);
    }
  };

  const handleSaveReceipt = handleSaveOrUpdateReceipt;

  const handleLoadReceiptFromHistory = (receipt) => {
    // Cargar datos del recibo en el formulario
    updateEmployee(receipt.employees.name, receipt.employee_id);
    updateField('month', receipt.month);
    updateField('year', receipt.year);
    updateField('hoursWorked', receipt.hours_worked.toString());
    updateField('overtimeHours', receipt.overtime_hours);
    
    // Usar los campos separados para domingos y feriados
    updateField('sundayHours', receipt.sunday_hours || 0);
    updateField('holidayHours', receipt.holiday_hours || 0);
    
    updateField('advances', receipt.advances);
    updateField('comments', receipt.comments || '');

    // Configurar tarifas
    updateHourlyRateData({
      baseRate: receipt.base_hourly_rate,
      finalRate: receipt.base_hourly_rate,
      overtimeRate: receipt.overtime_hourly_rate
    });

    // Cargar gastos extras del recibo
    if (receipt.expenses && receipt.expenses.length > 0) {
      // Convertir el formato de gastos del recibo al formato del formulario
      const formattedExpenses = receipt.expenses.map(expense => ({
        description: expense.description,
        amount: safeParseFloat(expense.amount)
      }));
      setAllExpenses(formattedExpenses);
    } else {
      // Si no hay gastos, limpiar la lista
      setAllExpenses([]);
    }

    // Ocultar historial y mostrar mensaje
    setShowHistory(false);
    setSaveMessage({
      type: 'success',
      text: `Recibo de ${receipt.month} ${receipt.year} cargado en el formulario`
    });

    setTimeout(() => setSaveMessage(null), 3000);
  };

  const handleEditReceiptFromHistory = (receipt) => {
    // Cargar datos del recibo en el formulario para edición
    handleLoadReceiptFromHistory(receipt);
    
    // Marcar que estamos editando este recibo
    setEditingReceipt(receipt);
    
    // Cambiar el mensaje para indicar modo edición
    setSaveMessage({
      type: 'info',
      text: `Editando recibo de ${receipt.month} ${receipt.year}. Realiza los cambios y guarda para actualizar.`
    });
  };

  const handleQuickExport = () => {
    // Generar summary para exportación rápida sin mostrarlo
    try {
      const quickSummary = generateSalarySummary({
        formData,
        hourlyRateData,
        expenses
      });
      return quickSummary;
    } catch (error) {
      console.error('Error al generar datos para exportación:', error);
      return null;
    }
  };

  // Verificar si hay datos suficientes para exportar
  const canExport = formData.employeeName && 
                   formData.hoursWorked && 
                   hourlyRateData.finalRate > 0;

  const canSaveReceipt = summary && formData.employeeId;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="relative">
      {/* Contenido principal centrado */}
      <div className={`space-y-6 max-w-6xl mx-auto transition-all duration-300 ${showHistory ? 'lg:mr-80' : ''}`}>
        {/* Calculadora */}
        <CalculatorForm
          formData={formData}
          hourlyRateData={hourlyRateData}
          expenses={expenses}
          onUpdateField={updateField}
          onUpdateEmployee={updateEmployee}
          onUpdateHourlyRateData={updateHourlyRateData}
          onAddExpense={addExpense}
          onRemoveExpense={removeExpense}
          onCalculate={handleCalculate}
        />

        {/* Botones de acción */}
        <div className="flex justify-center gap-4">
          <Button
            onClick={() => setShowHistory(!showHistory)}
            variant="outline"
            disabled={!formData.employeeId}
          >
            {showHistory ? 'Ocultar' : 'Ver'} Historial
          </Button>
          
          {editingReceipt && (
            <Button
              onClick={() => {
                setEditingReceipt(null);
                setSaveMessage({
                  type: 'info',
                  text: 'Edición cancelada'
                });
                setTimeout(() => setSaveMessage(null), 2000);
              }}
              variant="outline"
              className="border-red-600 text-red-400 hover:text-red-300"
            >
              Cancelar Edición
            </Button>
          )}
          
          {canSaveReceipt && (
            <Button
              onClick={handleSaveReceipt}
              disabled={savingReceipt}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {savingReceipt 
                ? (editingReceipt ? 'Actualizando...' : 'Guardando...') 
                : (editingReceipt ? 'Actualizar Recibo' : 'Guardar Recibo')
              }
            </Button>
          )}
        </div>

        {/* Mensaje de guardado/error - Movido aquí para mayor visibilidad */}
        {saveMessage && (
          <Card className={`${
            saveMessage.type === 'success' 
              ? 'bg-green-900 border-green-500' 
              : saveMessage.type === 'error'
              ? 'bg-red-900 border-red-500'
              : 'bg-blue-900 border-blue-500'
          }`}>
            <div className="text-center py-3">
              <span className={
                saveMessage.type === 'success' 
                  ? 'text-green-200' 
                  : saveMessage.type === 'error'
                  ? 'text-red-200'
                  : 'text-blue-200'
              }>
                {saveMessage.text}
              </span>
            </div>
          </Card>
        )}

        {/* Exportación rápida */}
        {canExport && !summary && (
          <div className="text-center py-4">
            <p className="text-gray-400 text-sm mb-3">
              ¿Quieres exportar los datos sin generar el recibo?
            </p>
            <ExportButtons 
              summary={handleQuickExport()} 
              employeeName={formData.employeeName}
              className="justify-center"
            />
          </div>
        )}

        {/* Recibo */}
        <Recibo 
          summary={summary} 
          onPrint={handlePrint} 
        />
      </div>

      {/* Panel lateral deslizante para historial */}
      <div className={`
        fixed top-0 right-0 h-full w-80 bg-gray-800 border-l border-gray-700 
        transform transition-transform duration-300 ease-in-out z-50
        ${showHistory ? 'translate-x-0' : 'translate-x-full'}
        overflow-y-auto
      `}>
        <div className="p-4">
          {/* Header del panel */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white">Historial de Recibos</h2>
            <Button
              onClick={() => setShowHistory(false)}
              variant="outline"
              size="sm"
              className="text-gray-300 hover:text-white border-gray-600"
            >
              ✕
            </Button>
          </div>
          
          {/* Contenido del historial */}
          <ReceiptHistory
            employeeId={formData.employeeId}
            employeeName={formData.employeeName}
            onLoadReceipt={handleLoadReceiptFromHistory}
            onEditReceipt={handleEditReceiptFromHistory}
            compact={true}
          />
        </div>
      </div>

      {/* Overlay para cerrar el panel en móvil */}
      {showHistory && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={() => setShowHistory(false)}
        />
      )}
      
      <footer className="text-center text-gray-500 py-4 text-sm">
        {APP_CONFIG.company} - {APP_CONFIG.name} - {APP_CONFIG.currentYear}
      </footer>
    </div>
  );
}