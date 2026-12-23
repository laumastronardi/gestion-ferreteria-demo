import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReceipts } from '../hooks/useReceipts';
import { useEmployees } from '../hooks/useEmployees';
import { Card, LoadingSpinner, ErrorMessage } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { SelectField, FormField } from '../components/ui/FormFields';
import { formatCurrency, calculateWeekendPayments } from '../utils/salary';
import { formatHours, generateYearOptions } from '../utils/formatters';
import { exportToExcel } from '../utils/exportUtils';
import { getCurrentDateArgentina, formatDateDisplay } from '../utils/dateTime';
import { convertReceiptToSummary } from '../utils/receiptConverter';
import { enrichReceiptWithCalculations } from '../utils/receiptEnrichment';
import { MONTHS } from '../constants';

export default function ReceiptsView() {
  const { receipts, loading, error, loadAllReceipts, removeReceipt, loadStats, loadStatsByMonth, stats } = useReceipts();
  const { employees } = useEmployees();
  const navigate = useNavigate();
  
  const currentDate = getCurrentDateArgentina();
  const currentMonth = MONTHS[currentDate.getMonth()];
  const currentYear = currentDate.getFullYear();
  
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [filters, setFilters] = useState({
    employeeId: '',
    year: currentYear,
    month: ''
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatsMonth, setSelectedStatsMonth] = useState(currentMonth);
  const [selectedStatsYear, setSelectedStatsYear] = useState(currentYear);

  useEffect(() => {
    loadReceiptsData();
  }, [currentPage, filters]);

  useEffect(() => {
    loadStatsByMonth(selectedStatsMonth, selectedStatsYear);
  }, [selectedStatsMonth, selectedStatsYear]);

  const loadReceiptsData = async () => {
    const result = await loadAllReceipts(currentPage, 20, filters);
    setTotalPages(result.totalPages);
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({
      ...prev,
      [field]: value
    }));
    setCurrentPage(0); // Reset to first page when filtering
  };

  const handleStatsMonthChange = (month) => {
    setSelectedStatsMonth(month);
  };

  const handleStatsYearChange = (year) => {
    setSelectedStatsYear(parseInt(year));
  };

  const handleDeleteReceipt = async (receiptId) => {
    if (window.confirm('¿Estás seguro de que quieres eliminar este recibo?')) {
      try {
        await removeReceipt(receiptId);
        loadReceiptsData(); // Reload data
      } catch (error) {
        console.error('Error al eliminar recibo:', error);
      }
    }
  };

  const handleEditReceipt = (receipt) => {
    // Guardar el recibo a editar en localStorage para pasarlo a SalaryView
    localStorage.setItem('editingReceipt', JSON.stringify(receipt));
    // Navegar a la vista de calculadora
    navigate('/salary');
  };

  const handleExportReceipt = async (receipt) => {
    try {
      const summaryData = convertReceiptToSummary(receipt);
      await exportToExcel(summaryData, summaryData.employeeName);
    } catch (error) {
      console.error('Error al exportar recibo:', error);
      alert(error.userMessage || 'Error al exportar el recibo a Excel');
    }
  };

  const clearFilters = () => {
    setFilters({
      employeeId: '',
      year: getCurrentDateArgentina().getFullYear(),
      month: ''
    });
    setSearchTerm('');
    setCurrentPage(0);
  };

  const yearOptions = generateYearOptions();

  return (
    <div className="space-y-6">
      {/* Estadísticas */}
      {stats && (
        <div className="bg-gray-800 rounded-lg p-6 shadow-lg">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4">
            <h3 className="text-lg font-semibold text-white mb-2 sm:mb-0">📊 Estadísticas</h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedStatsMonth}
                onChange={(e) => handleStatsMonthChange(e.target.value)}
                className="bg-gray-700 text-white px-3 py-1 rounded text-sm border border-gray-600 focus:border-blue-500 focus:outline-none"
              >
                {MONTHS.map(month => (
                  <option key={month} value={month}>{month}</option>
                ))}
              </select>
              <select
                value={selectedStatsYear}
                onChange={(e) => handleStatsYearChange(e.target.value)}
                className="bg-gray-700 text-white px-3 py-1 rounded text-sm border border-gray-600 focus:border-blue-500 focus:outline-none"
              >
                {yearOptions.map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="text-center p-4 bg-gray-700 rounded-lg">
              <div className="text-2xl font-bold text-yellow-400">{formatHours(stats.month_basic_hours || 0)}</div>
              <div className="text-sm text-gray-300">Horas Básicas</div>
            </div>
            <div className="text-center p-4 bg-gray-700 rounded-lg">
              <div className="text-2xl font-bold text-orange-400">{formatHours(stats.month_overtime_hours || 0)}</div>
              <div className="text-sm text-gray-300">Horas Extra</div>
            </div>
            <div className="text-center p-4 bg-gray-700 rounded-lg">
              <div className="text-2xl font-bold text-purple-400">{formatCurrency(stats.month_total_paid || 0)}</div>
              <div className="text-sm text-gray-300">Total Pagado</div>
            </div>
          </div>
          
          <div className="text-center text-xs text-gray-400 mt-3">
            {stats.month_name} • {stats.receipts_count || 0} recibo{(stats.receipts_count || 0) !== 1 ? 's' : ''}
          </div>
        </div>
      )}

      {/* Filtros */}
      <Card title="Gestión de Recibos">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <SelectField
            label="Empleado"
            value={filters.employeeId}
            onChange={(e) => handleFilterChange('employeeId', e.target.value)}
            options={employees.map(emp => ({
              value: emp.id,
              label: emp.name
            }))}
            placeholder="Todos los empleados"
          />
          
          <SelectField
            label="Año"
            value={filters.year.toString()}
            onChange={(e) => handleFilterChange('year', parseInt(e.target.value))}
            options={yearOptions}
          />
          
          <SelectField
            label="Mes"
            value={filters.month}
            onChange={(e) => handleFilterChange('month', e.target.value)}
            options={MONTHS}
            placeholder="Todos los meses"
          />

          <div className="flex items-end">
            <Button onClick={clearFilters} variant="outline" className="w-full">
              Limpiar Filtros
            </Button>
          </div>
        </div>

        <ErrorMessage message={error} className="mb-4" />

        {loading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner />
          </div>
        ) : (
          <>
            {/* Lista de recibos */}
            <div className="space-y-3">
              {receipts.length === 0 ? (
                <div className="text-center text-gray-400 py-8">
                  No se encontraron recibos con los filtros aplicados
                </div>
              ) : (
                receipts.map((receipt) => (
                  <ReceiptListItem
                    key={receipt.id}
                    receipt={receipt}
                    onDelete={() => handleDeleteReceipt(receipt.id)}
                    onExport={() => handleExportReceipt(receipt)}
                    onEdit={() => handleEditReceipt(receipt)}
                  />
                ))
              )}
            </div>

            {/* Paginación */}
            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-4 mt-6">
                <Button
                  onClick={() => setCurrentPage(Math.max(0, currentPage - 1))}
                  disabled={currentPage === 0}
                  variant="outline"
                  size="sm"
                >
                  Anterior
                </Button>
                
                <span className="text-gray-400">
                  Página {currentPage + 1} de {totalPages}
                </span>
                
                <Button
                  onClick={() => setCurrentPage(Math.min(totalPages - 1, currentPage + 1))}
                  disabled={currentPage === totalPages - 1}
                  variant="outline"
                  size="sm"
                >
                  Siguiente
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

function ReceiptListItem({ receipt, onDelete, onExport, onEdit }) {
  const [isExpanded, setIsExpanded] = useState(false);

  // Asegurar que el recibo tenga todos los cálculos
  const enrichedReceipt = enrichReceiptWithCalculations(receipt);
  
  // El total pagado ahora incluye solo pagos reales + gastos positivos
  const totalPaid = enrichedReceipt.total_salary;
  
  // Calcular pagos de domingos y feriados
  const weekendPayments = calculateWeekendPayments(enrichedReceipt);

  const formatReceiptDate = (dateString) => {
    return formatDateDisplay(dateString);
  };

  return (
    <div className="border border-gray-600 rounded-lg bg-gray-800">
      {/* Header */}
      <div 
        className="p-4 cursor-pointer hover:bg-gray-700 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div className="flex-1 min-w-0 basis-64">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div>
                <h3 className="font-semibold text-white text-lg">
                  {enrichedReceipt.employees?.name || 'Empleado Desconocido'}
                </h3>
                <span className="text-gray-400 text-sm">
                  {enrichedReceipt.month} {enrichedReceipt.year}
                </span>
              </div>
              
              <div className="text-center">
                <div className="text-sm text-gray-400">Horas Trabajadas</div>
                <div className="font-semibold text-blue-400">{formatHours(enrichedReceipt.hours_worked)}h</div>
              </div>
              
              {enrichedReceipt.overtime_hours > 0 && (
                <div className="text-center">
                  <div className="text-sm text-gray-400">Horas Extra</div>
                  <div className="font-semibold text-orange-400">{formatHours(enrichedReceipt.overtime_hours)}h</div>
                </div>
              )}
              
              {(enrichedReceipt.sunday_hours > 0 || enrichedReceipt.holiday_hours > 0) && (
                <div className="text-center">
                  <div className="text-sm text-gray-400">Dom/Feriados</div>
                  <div className="font-semibold text-yellow-400">
                    {enrichedReceipt.sunday_hours > 0 && enrichedReceipt.holiday_hours > 0 
                      ? `${enrichedReceipt.sunday_hours}D + ${enrichedReceipt.holiday_hours}F`
                      : enrichedReceipt.sunday_hours > 0 
                        ? `${enrichedReceipt.sunday_hours} Dom${enrichedReceipt.sunday_hours > 1 ? 's' : ''}`
                        : `${enrichedReceipt.holiday_hours} Fer${enrichedReceipt.holiday_hours > 1 ? 's' : ''}`
                    }
                  </div>
                </div>
              )}
              
              <div className="text-center">
                <div className="text-sm text-gray-400">Total Pagado</div>
                <div className="font-bold text-green-400 text-lg">
                  {formatCurrency(totalPaid)}
                </div>
              </div>
            </div>
            
            <div className="mt-2 text-xs text-gray-500">
              Creado: {formatReceiptDate(enrichedReceipt.created_at)}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-4">
            <Button
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              variant="outline"
              size="sm"
              className="text-blue-400 hover:text-blue-300 hover:bg-blue-900"
            >
              ✏️ Editar
            </Button>
            <Button
              onClick={(e) => {
                e.stopPropagation();
                onExport();
              }}
              variant="outline"
              size="sm"
              className="text-green-400 hover:text-green-300 hover:bg-green-900"
            >
              📊 Excel
            </Button>
            <Button
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              variant="outline"
              size="sm"
              className="text-red-400 hover:text-red-300 hover:bg-red-900"
            >
              🗑️ Eliminar
            </Button>
            <span className="text-gray-400">
              {isExpanded ? '▼' : '▶'}
            </span>
          </div>
        </div>
      </div>

      {/* Detalles expandidos */}
      {isExpanded && (
        <div className="border-t border-gray-600 p-4 bg-gray-750">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-sm">
            {/* Resumen de Horas y Pagos */}
            <div>
              <h4 className="font-semibold text-white mb-3 border-b border-gray-600 pb-1">Resumen de Trabajo</h4>
              <div className="space-y-2 text-gray-300">
                <div className="flex justify-between">
                  <span>Horas trabajadas:</span>
                  <span className="font-semibold">{formatHours(enrichedReceipt.hours_worked)}h</span>
                </div>
                <div className="flex justify-between">
                  <span>Pago regular:</span>
                  <span className="text-blue-400">{formatCurrency(enrichedReceipt.regular_pay)}</span>
                </div>
                
                {enrichedReceipt.overtime_hours > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span>Horas extras:</span>
                      <span className="font-semibold">{formatHours(enrichedReceipt.overtime_hours)}h</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Pago extras:</span>
                      <span className="text-orange-400">{formatCurrency(enrichedReceipt.overtime_pay)}</span>
                    </div>
                  </>
                )}
                
                {(enrichedReceipt.sunday_hours > 0 || enrichedReceipt.holiday_hours > 0) && (
                  <>
                    {enrichedReceipt.sunday_hours > 0 && (
                      <div className="flex justify-between">
                        <span>{enrichedReceipt.sunday_hours === 1 ? '1 Domingo' : `${enrichedReceipt.sunday_hours} Domingos`}:</span>
                        <span className="text-yellow-400">{formatCurrency(weekendPayments.sundayPay)}</span>
                      </div>
                    )}
                    
                    {enrichedReceipt.holiday_hours > 0 && (
                      <div className="flex justify-between">
                        <span>{enrichedReceipt.holiday_hours === 1 ? '1 Feriado' : `${enrichedReceipt.holiday_hours} Feriados`}:</span>
                        <span className="text-yellow-400">{formatCurrency(weekendPayments.holidayPay)}</span>
                      </div>
                    )}
                  </>
                )}
                
                {enrichedReceipt.positive_expenses_total && enrichedReceipt.positive_expenses_total > 0 && (
                  <div className="flex justify-between">
                    <span>Pagos extras:</span>
                    <span className="text-green-400">+{formatCurrency(enrichedReceipt.positive_expenses_total)}</span>
                  </div>
                )}
                
                <div className="border-t border-gray-600 pt-2 mt-2 space-y-2">
                  <div className="flex justify-between font-bold text-blue-400">
                    <span>Total Pagado:</span>
                    <span>{formatCurrency(totalPaid)}</span>
                  </div>
                  {enrichedReceipt.advances > 0 && (
                    <div className="flex justify-between text-red-400">
                      <span>- Adelantos:</span>
                      <span>-{formatCurrency(enrichedReceipt.advances)}</span>
                    </div>
                  )}
                  {(enrichedReceipt.expenses_total - (enrichedReceipt.positive_expenses_total || 0)) < 0 && (
                    <div className="flex justify-between text-red-400">
                      <span>- Gastos extra:</span>
                      <span>{formatCurrency(enrichedReceipt.expenses_total - (enrichedReceipt.positive_expenses_total || 0))}</span>
                    </div>
                  )}
                  <div className="border-t border-gray-500 pt-2">
                    <div className="flex justify-between font-bold text-green-400">
                      <span>Salario Neto:</span>
                      <span>{formatCurrency(enrichedReceipt.net_salary)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Tarifas Aplicadas */}
            <div>
              <h4 className="font-semibold text-white mb-3 border-b border-gray-600 pb-1">Tarifas Aplicadas</h4>
              <div className="space-y-2 text-gray-300">
                <div className="flex justify-between">
                  <span>Tarifa base:</span>
                  <span className="font-semibold">{formatCurrency(enrichedReceipt.base_hourly_rate)}/hr</span>
                </div>
                <div className="flex justify-between">
                  <span>Tarifa extra:</span>
                  <span className="font-semibold">{formatCurrency(enrichedReceipt.overtime_hourly_rate)}/hr</span>
                </div>
              </div>
            </div>

            {/* Información Adicional */}
            <div>
              <h4 className="font-semibold text-white mb-3 border-b border-gray-600 pb-1">Información</h4>
              <div className="space-y-2 text-gray-300">
                <div>
                  <span className="text-gray-400">Período:</span>
                  <div className="font-semibold">{enrichedReceipt.month} {enrichedReceipt.year}</div>
                </div>
                <div>
                  <span className="text-gray-400">Creado:</span>
                  <div className="text-sm">{formatReceiptDate(enrichedReceipt.created_at)}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Comentarios */}
          {enrichedReceipt.comments && (
            <div className="mt-6">
              <h4 className="font-semibold text-white mb-2 border-b border-gray-600 pb-1">Comentarios</h4>
              <div className="text-gray-300 bg-gray-700 p-3 rounded text-sm">
                {enrichedReceipt.comments}
              </div>
            </div>
          )}

          {/* Gastos extras */}
          {enrichedReceipt.expenses && enrichedReceipt.expenses.length > 0 && (
            <div className="mt-6">
              <h4 className="font-semibold text-white mb-2 border-b border-gray-600 pb-1">Gastos Extras</h4>
              <div className="bg-gray-700 p-3 rounded">
                <div className="space-y-2">
                  {enrichedReceipt.expenses.map((expense, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span className="text-gray-300">{expense.description}</span>
                      <span className={expense.amount < 0 ? 'text-red-400 font-semibold' : 'text-green-400 font-semibold'}>
                        {expense.amount < 0 ? '-' : '+'}{formatCurrency(Math.abs(expense.amount))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
