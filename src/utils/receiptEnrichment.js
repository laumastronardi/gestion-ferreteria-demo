/**
 * Función universal para calcular todos los valores derivados de un recibo
 * Reemplaza la dependencia de campos calculados en la base de datos
 */

import { SALARY_CONSTANTS } from '../constants';
import { calculateWeekendPayments } from './salary.js';
import { safeParseFloat } from './formatters';

/**
 * Calcula todos los valores derivados a partir de los datos base de un recibo
 * @param {Object} receipt - Recibo con datos base desde la BD
 * @returns {Object} - Recibo enriquecido con todos los valores calculados
 */
export function enrichReceiptWithCalculations(receipt) {
  if (!receipt) return null;

  // Extraer datos base
  const {
    hours_worked = 0,
    overtime_hours = 0,
    sunday_hours = 0,
    holiday_hours = 0,
    base_hourly_rate = 0,
    overtime_hourly_rate = null,
    advances = 0,
    expenses = []
  } = receipt;

  // Calcular pagos individuales
  const regular_pay = hours_worked * base_hourly_rate;
  const overtime_pay = overtime_hours * (overtime_hourly_rate || base_hourly_rate * 1.5);
  
  // Calcular pagos de fin de semana
  const weekendPayments = calculateWeekendPayments({
    base_hourly_rate,
    sunday_hours,
    holiday_hours
  });
  
  // Calcular total de gastos (solo positivos para el total pagado)
  const expenses_total = Array.isArray(expenses) 
    ? expenses.reduce((sum, expense) => sum + safeParseFloat(expense.amount), 0)
    : 0;
    
  const positive_expenses_total = Array.isArray(expenses)
    ? expenses.reduce((sum, expense) => {
        const amount = safeParseFloat(expense.amount);
        return amount > 0 ? sum + amount : sum;
      }, 0)
    : 0;

  // Calcular totales
  // Total pagado = solo los pagos reales (sin descontar adelantos ni gastos negativos)
  const total_salary = regular_pay + overtime_pay + weekendPayments.sundayPay + weekendPayments.holidayPay + positive_expenses_total;
  
  // Salario neto = total menos adelantos (incluye gastos negativos)
  const net_salary = regular_pay + overtime_pay + weekendPayments.sundayPay + weekendPayments.holidayPay + expenses_total - advances;

  // Retornar recibo enriquecido con todos los cálculos
  return {
    ...receipt,
    // Campos calculados dinámicamente
    regular_pay,
    overtime_pay,
    sunday_pay: weekendPayments.sundayPay,
    holiday_pay: weekendPayments.holidayPay,
    expenses_total,
    positive_expenses_total, // Solo gastos positivos
    total_salary, // Pago total real (con gastos positivos)
    net_salary, // Salario neto (con adelantos y gastos negativos)
    
    // Para compatibilidad legacy
    weekend_hours: sunday_hours + holiday_hours,
    weekend_pay: weekendPayments.sundayPay + weekendPayments.holidayPay
  };
}

/**
 * Enriquece una lista de recibos con cálculos
 * @param {Array} receipts - Lista de recibos desde la BD
 * @returns {Array} - Lista de recibos enriquecidos
 */
export function enrichReceiptsWithCalculations(receipts) {
  if (!Array.isArray(receipts)) return [];
  return receipts.map(enrichReceiptWithCalculations);
}

/**
 * Hook personalizado para obtener un recibo con cálculos automáticos
 * @param {Object} rawReceipt - Recibo raw desde la BD
 * @returns {Object} - Recibo enriquecido con cálculos
 */
export function useCalculatedReceipt(rawReceipt) {
  return enrichReceiptWithCalculations(rawReceipt);
}
