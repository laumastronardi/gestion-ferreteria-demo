// src/components/ReceiptHistory.jsx
import React, { useState } from 'react';
import { useReceiptHistory } from '../hooks/useReceipts';
import { Card, LoadingSpinner, ErrorMessage } from './ui/Layout';
import { Button } from './ui/Button';
import { formatCurrency, calculateWeekendPayments } from '../utils/salary';
import { formatHours, formatDateCompact } from '../utils/formatters';
import { formatDateDisplay } from '../utils/dateTime';
import { enrichReceiptWithCalculations } from '../utils/receiptEnrichment';

export function ReceiptHistory({ 
  employeeId,
  employeeName, 
  onLoadReceipt, 
  onEditReceipt,
  compact = false 
}) {
  const { history, loading, error, refreshHistory } = useReceiptHistory(employeeId);
  const [expandedReceipt, setExpandedReceipt] = useState(null);

  if (!employeeId) {
    return (
      <Card title="Historial de Recibos" className={compact ? '' : 'max-w-4xl mx-auto'}>
        <div className="text-center text-gray-400 py-8">
          Selecciona un empleado para ver su historial de recibos
        </div>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card title="Historial de Recibos" className={compact ? '' : 'max-w-4xl mx-auto'}>
        <div className="flex justify-center py-8">
          <LoadingSpinner />
        </div>
      </Card>
    );
  }

  const toggleExpanded = (receiptId) => {
    setExpandedReceipt(expandedReceipt === receiptId ? null : receiptId);
  };

  return (
    <Card 
      title={compact ? `Historial - ${employeeName?.split(' ')[0] || 'Empleado'}` : `Historial de Recibos - ${employeeName}`} 
      className={compact ? '' : 'max-w-4xl mx-auto'}
    >
      <ErrorMessage message={error} className="mb-4" />
      
      <div className={`flex ${compact ? 'flex-col gap-2' : 'justify-between items-center'} mb-4`}>
        <div className="text-sm text-gray-400">
          {history.length} recibo{history.length !== 1 ? 's' : ''} encontrado{history.length !== 1 ? 's' : ''}
        </div>
        <Button 
          onClick={refreshHistory}
          size="sm"
          variant="outline"
          className={compact ? 'w-full' : ''}
        >
          Actualizar
        </Button>
      </div>

      {history.length === 0 ? (
        <div className="text-center text-gray-400 py-8">
          No hay recibos guardados para este empleado
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((receipt) => (
            <ReceiptCard 
              key={receipt.id}
              receipt={receipt}
              isExpanded={expandedReceipt === receipt.id}
              onToggleExpanded={() => toggleExpanded(receipt.id)}
              onLoadReceipt={onLoadReceipt}
              onEditReceipt={onEditReceipt}
              compact={compact}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function ReceiptCard({ receipt, isExpanded, onToggleExpanded, onLoadReceipt, onEditReceipt, compact = false }) {
  // Asegurar que el recibo tenga todos los cálculos
  const enrichedReceipt = enrichReceiptWithCalculations(receipt);
  
  const {
    id,
    month,
    year,
    hours_worked,
    overtime_hours,
    sunday_hours,
    holiday_hours,
    net_salary,
    total_salary,
    advances,
    expenses_total,
    created_at
  } = enrichedReceipt;

  // El total pagado ahora incluye solo pagos reales + gastos positivos
  const totalPaid = enrichedReceipt.total_salary;
  
  // Calcular pagos de domingos y feriados
  const weekendPayments = calculateWeekendPayments(enrichedReceipt);

  const handleLoadReceipt = () => {
    if (onLoadReceipt) {
      onLoadReceipt(receipt);
    }
  };

  const handleEditReceipt = () => {
    if (onEditReceipt) {
      onEditReceipt(receipt);
    }
  };

  return (
    <div className="border border-gray-600 rounded-lg bg-gray-800">
      {/* Header del recibo */}
      <div 
        className={`${compact ? 'p-3' : 'p-4'} cursor-pointer hover:bg-gray-700 transition-colors flex justify-between items-center`}
        onClick={onToggleExpanded}
      >
        <div className="flex-1">
          <div className={`flex items-center ${compact ? 'flex-col' : 'justify-between'}`}>
            <h3 className={`font-semibold text-white ${compact ? 'text-sm' : ''}`}>
              {month} {year}
            </h3>
            {!compact && (
              <div className="text-sm text-gray-400">
                {formatDateDisplay(created_at)}
              </div>
            )}
          </div>
          
          <div className={`${compact ? 'mt-1' : 'mt-2'} ${compact ? 'text-xs' : 'text-sm'} text-gray-300 ${compact ? 'space-y-1' : 'flex gap-4'}`}>
            <div className="font-semibold text-green-400">
              {formatCurrency(totalPaid)}
            </div>
            {compact ? (
              <div className="text-gray-400">
                {formatDateCompact(created_at)}
              </div>
            ) : (
              <>
                <span>{formatHours(hours_worked)}h trabajadas</span>
                {overtime_hours > 0 && <span>{formatHours(overtime_hours)}h extras</span>}
                {(sunday_hours > 0 || holiday_hours > 0) && (
                  <span>
                    {sunday_hours > 0 && `${sunday_hours} dom`}
                    {sunday_hours > 0 && holiday_hours > 0 && ', '}
                    {holiday_hours > 0 && `${holiday_hours} fer`}
                  </span>
                )}
                <span>Creado: {formatDateDisplay(created_at)}</span>
              </>
            )}
          </div>
        </div>

        <div className="ml-2 text-gray-400">
          {isExpanded ? '▼' : '▶'}
        </div>
      </div>

      {/* Detalles expandidos */}
      {isExpanded && (
        <div className="border-t border-gray-600 p-4 bg-gray-750">
          <ReceiptDetails receipt={receipt} compact={compact} />
          
          <div className={`mt-4 flex gap-2 ${compact ? 'flex-col' : 'flex-row'}`}>
            <Button 
              onClick={handleLoadReceipt}
              size="sm"
              variant="outline"
              className={compact ? 'w-full text-xs' : 'flex-1'}
            >
              {compact ? 'Cargar' : 'Cargar en Calculadora'}
            </Button>
            
            <Button 
              onClick={handleEditReceipt}
              size="sm"
              className={`${compact ? 'w-full text-xs' : 'flex-1'} bg-blue-600 hover:bg-blue-700`}
            >
              {compact ? 'Editar' : 'Editar Recibo'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReceiptDetails({ receipt, compact = false }) {
  // Asegurar que el recibo tenga todos los cálculos
  const enrichedReceipt = enrichReceiptWithCalculations(receipt);
  
  const {
    hours_worked,
    overtime_hours,
    sunday_hours,
    holiday_hours,
    base_hourly_rate,
    overtime_hourly_rate,
    regular_pay,
    overtime_pay,
    total_salary,
    advances,
    expenses_total,
    net_salary,
    comments,
    expenses
  } = enrichedReceipt;

  // El total pagado ahora incluye solo pagos reales + gastos positivos
  const totalPaid = enrichedReceipt.total_salary;
  
  // Calcular pagos de domingos y feriados
  const weekendPayments = calculateWeekendPayments(enrichedReceipt);

  if (compact) {
    return (
      <div className="space-y-2 text-xs">
        {/* Información resumida más compacta */}
        <div className="grid grid-cols-2 gap-2 text-gray-300">
          <div className="flex justify-between">
            <span>Horas:</span>
            <span>{formatHours(hours_worked)}h</span>
          </div>
          <div className="flex justify-between">
            <span>Extras:</span>
            <span>{formatHours(overtime_hours)}h</span>
          </div>
          {(sunday_hours > 0 || holiday_hours > 0) && (
            <>
              {sunday_hours > 0 && (
                <div className="flex justify-between">
                  <span>Domingos:</span>
                  <span>{sunday_hours}</span>
                </div>
              )}
              {holiday_hours > 0 && (
                <div className="flex justify-between">
                  <span>Feriados:</span>
                  <span>{holiday_hours}</span>
                </div>
              )}
            </>
          )}
          <div className="flex justify-between">
            <span>Tarifa:</span>
            <span>${base_hourly_rate}</span>
          </div>
        </div>
        
        {/* Totales principales */}
        <div className="space-y-1 pt-2 border-t border-gray-600">
          <div className="flex justify-between text-gray-300">
            <span>Total Pagado:</span>
            <span>{formatCurrency(totalPaid)}</span>
          </div>
          {advances > 0 && (
            <div className="flex justify-between text-red-400">
              <span>Adelantos:</span>
              <span>-{formatCurrency(advances)}</span>
            </div>
          )}
          {enrichedReceipt.positive_expenses_total && enrichedReceipt.positive_expenses_total > 0 && (
            <div className="flex justify-between text-gray-300">
              <span>Pagos extras:</span>
              <span className="text-green-400">+{formatCurrency(enrichedReceipt.positive_expenses_total)}</span>
            </div>
          )}
          <div className="border-t border-gray-600 pt-2 space-y-1">
            <div className="flex justify-between font-bold text-blue-400">
              <span>Total Pagado:</span>
              <span>{formatCurrency(totalPaid)}</span>
            </div>
            {enrichedReceipt.advances > 0 && (
              <div className="flex justify-between text-red-400 text-xs">
                <span>- Adelantos:</span>
                <span>-{formatCurrency(enrichedReceipt.advances)}</span>
              </div>
            )}
            {(enrichedReceipt.expenses_total - (enrichedReceipt.positive_expenses_total || 0)) < 0 && (
              <div className="flex justify-between text-red-400 text-xs">
                <span>- Gastos extra:</span>
                <span>{formatCurrency(enrichedReceipt.expenses_total - (enrichedReceipt.positive_expenses_total || 0))}</span>
              </div>
            )}
            <div className="border-t border-gray-500 pt-1">
              <div className="flex justify-between font-bold text-green-400">
                <span>Salario Neto:</span>
                <span>{formatCurrency(enrichedReceipt.net_salary)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
      {/* Información de horas y tarifas */}
      <div>
        <h4 className="font-semibold text-white mb-2">Horas y Tarifas</h4>
        <div className="space-y-1 text-gray-300">
          <div className="flex justify-between">
            <span>Tarifa base:</span>
            <span>{formatCurrency(base_hourly_rate)}/hr</span>
          </div>
          <div className="flex justify-between">
            <span>Tarifa extra:</span>
            <span>{formatCurrency(overtime_hourly_rate)}/hr</span>
          </div>
          <div className="flex justify-between">
            <span>Horas trabajadas:</span>
            <span>{formatHours(hours_worked)} hs</span>
          </div>
          <div className="flex justify-between">
            <span>Horas extras:</span>
            <span>{formatHours(overtime_hours)} hs</span>
          </div>
          
          {(sunday_hours > 0 || holiday_hours > 0) && (
            <>
              {sunday_hours > 0 && (
                <div className="flex justify-between">
                  <span>Días domingos (2x):</span>
                  <span>{sunday_hours} días</span>
                </div>
              )}
              {holiday_hours > 0 && (
                <div className="flex justify-between">
                  <span>Días feriados (1x):</span>
                  <span>{holiday_hours} días</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Información de pagos */}
      <div>
        <h4 className="font-semibold text-white mb-2">Cálculos</h4>
        <div className="space-y-1 text-gray-300">
          <div className="flex justify-between">
            <span>Pago regular:</span>
            <span>{formatCurrency(regular_pay)}</span>
          </div>
          <div className="flex justify-between">
            <span>Pago extra:</span>
            <span>{formatCurrency(overtime_pay)}</span>
          </div>
          
          {(sunday_hours > 0 || holiday_hours > 0) && (
            <>
              {sunday_hours > 0 && (
                <div className="flex justify-between">
                  <span>Días Domingos (2x):</span>
                  <span>{formatCurrency(weekendPayments.sundayPay)}</span>
                </div>
              )}
              {holiday_hours > 0 && (
                <div className="flex justify-between">
                  <span>Días Feriados (1x):</span>
                  <span>{formatCurrency(weekendPayments.holidayPay)}</span>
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
          
          <div className="border-t border-gray-600 pt-2 space-y-1">
            <div className="flex justify-between font-bold text-blue-400">
              <span>Total Pagado:</span>
              <span>{formatCurrency(totalPaid)}</span>
            </div>
            {advances > 0 && (
              <div className="flex justify-between text-red-400">
                <span>- Adelantos:</span>
                <span>-{formatCurrency(advances)}</span>
              </div>
            )}
            {(enrichedReceipt.expenses_total - (enrichedReceipt.positive_expenses_total || 0)) < 0 && (
              <div className="flex justify-between text-red-400">
                <span>- Gastos extra:</span>
                <span>{formatCurrency(enrichedReceipt.expenses_total - (enrichedReceipt.positive_expenses_total || 0))}</span>
              </div>
            )}
            <div className="border-t border-gray-500 pt-1">
              <div className="flex justify-between font-bold text-green-400">
                <span>Salario Neto:</span>
                <span>{formatCurrency(enrichedReceipt.net_salary)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Gastos extras */}
      {expenses && expenses.length > 0 && (
        <div className="md:col-span-2">
          <h4 className="font-semibold text-white mb-2">Gastos Extras</h4>
          <div className="space-y-1 text-gray-300">
            {expenses.map((expense, index) => (
              <div key={index} className="flex justify-between">
                <span>{expense.description}</span>
                <span className={expense.amount < 0 ? 'text-red-400' : 'text-green-400'}>
                  {formatCurrency(expense.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Comentarios */}
      {comments && (
        <div className="md:col-span-2">
          <h4 className="font-semibold text-white mb-2">Comentarios</h4>
          <div className="text-gray-300 bg-gray-700 p-2 rounded text-xs">
            {comments}
          </div>
        </div>
      )}
    </div>
  );
}
