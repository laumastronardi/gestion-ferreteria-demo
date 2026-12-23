// src/utils/receiptConverter.js
import { calculateWeekendPayments } from './salary.js';
import { enrichReceiptWithCalculations } from './receiptEnrichment.js';

/**
 * Convierte un recibo de la base de datos al formato de summary 
 * esperado por las funciones de exportación
 */
export function convertReceiptToSummary(receipt) {
  // Primero enriquecer el recibo con todos los cálculos dinámicos
  const enrichedReceipt = enrichReceiptWithCalculations(receipt);
  
  // Calcular pagos de fin de semana dinámicamente
  const weekendPayments = calculateWeekendPayments(enrichedReceipt);

  return {
    employeeName: enrichedReceipt.employees?.name || 'Empleado Desconocido',
    month: enrichedReceipt.month,
    year: enrichedReceipt.year,
    hourlyRateData: {
      baseRate: enrichedReceipt.base_hourly_rate,
      finalRate: enrichedReceipt.base_hourly_rate,
      overtimeRate: enrichedReceipt.overtime_hourly_rate
    },
    worked: enrichedReceipt.hours_worked,
    overtime: enrichedReceipt.overtime_hours,
    sunday: enrichedReceipt.sunday_hours || 0,
    holiday: enrichedReceipt.holiday_hours || 0,
    sundayPay: weekendPayments.sundayPay,
    holidayPay: weekendPayments.holidayPay,
    // Para compatibilidad legacy
    weekend: (enrichedReceipt.sunday_hours || 0) + (enrichedReceipt.holiday_hours || 0),
    weekendPay: weekendPayments.sundayPay + weekendPayments.holidayPay,
    regularPay: enrichedReceipt.regular_pay,
    overtimePay: enrichedReceipt.overtime_pay,
    totalSalary: enrichedReceipt.total_salary,
    advances: enrichedReceipt.advances,
    expenses: enrichedReceipt.expenses || [],
    expensesTotal: enrichedReceipt.expenses_total,
    positiveExpensesTotal: enrichedReceipt.positive_expenses_total || 0,
    netSalary: enrichedReceipt.net_salary,
    comments: enrichedReceipt.comments
  };
}
