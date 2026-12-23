import { SALARY_CONSTANTS } from '../constants';

/**
 * Redondea un valor al centavo más cercano
 */
export function roundToNearestHundred(value) {
  return Math.round(value / 100) * 100;
}

/**
 * Formatea un número como moneda con formato argentino (separador de miles con punto y decimales con coma)
 */
export function formatCurrency(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return '$0,00';
  }
  
  const number = parseFloat(amount);
  
  // Convertir a formato argentino: separador de miles con punto y decimales con coma
  return '$' + number.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Convierte un string a número, retornando 0 si es inválido
 */
export function parseNumericValue(value) {
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Calcula los pagos de domingos y feriados basado en los datos del recibo
 */
export function calculateWeekendPayments(receipt) {
  const baseHourlyRate = parseNumericValue(receipt.base_hourly_rate);
  const sundayHours = parseNumericValue(receipt.sunday_hours);
  const holidayHours = parseNumericValue(receipt.holiday_hours);
  
  // Domingos: cantidad de días × 5 horas × tarifa × 2
  const sundayPay = sundayHours * SALARY_CONSTANTS.SUNDAY_BASE_HOURS * baseHourlyRate * SALARY_CONSTANTS.SUNDAY_MULTIPLIER;
  
  // Feriados: cantidad de días × 5 horas × tarifa
  const holidayPay = holidayHours * SALARY_CONSTANTS.HOLIDAY_BASE_HOURS * baseHourlyRate;
  
  return {
    sundayPay,
    holidayPay,
    totalWeekendPay: sundayPay + holidayPay
  };
}

/**
 * Calcula todos los valores relacionados con el salario basado en valor por hora final
 */
export function calculateSalaryValues({
  finalHourlyRate,
  overtimeHourlyRate,
  hoursWorked,
  overtimeHours,
  sundayHours,
  holidayHours,
  advances
}) {
  const baseHourlyRate = parseNumericValue(finalHourlyRate);
  const overtimeRate = parseNumericValue(overtimeHourlyRate) || baseHourlyRate * 1.5;
  
  const worked = parseNumericValue(hoursWorked);
  const overtime = parseNumericValue(overtimeHours);
  const sunday = parseNumericValue(sundayHours);
  const holiday = parseNumericValue(holidayHours);
  const advancesAmount = parseNumericValue(advances);

  const regularPay = worked * baseHourlyRate;
  const overtimePay = overtime * overtimeRate;
  
  // Domingos: siempre 5 horas × valor hora × 2
  const sundayPay = sunday * SALARY_CONSTANTS.SUNDAY_BASE_HOURS * baseHourlyRate * SALARY_CONSTANTS.SUNDAY_MULTIPLIER;
  
  // Feriados: siempre 5 horas × valor hora normal
  const holidayPay = holiday * SALARY_CONSTANTS.HOLIDAY_BASE_HOURS * baseHourlyRate;
  
  const totalSalary = regularPay + overtimePay + sundayPay + holidayPay;
  const netSalary = totalSalary - advancesAmount;

  return {
    hourlyRate: baseHourlyRate,
    worked,
    overtime,
    sunday,
    holiday,
    regularPay,
    overtimePay,
    sundayPay,
    holidayPay,
    // Para compatibilidad con tests y funciones legacy
    weekendPay: sundayPay + holidayPay,
    weekend: sunday + holiday,
    totalSalary,
    advances: advancesAmount,
    netSalary
  };
}

/**
 * Calcula el total de gastos extras
 */
export function calculateExpensesTotal(expenses) {
  return expenses.reduce((sum, expense) => sum + parseNumericValue(expense.amount), 0);
}

/**
 * Genera el resumen completo del salario
 */
export function generateSalarySummary({
  formData,
  hourlyRateData,
  expenses
}) {
  const { employeeName, month, year, advances, comments } = formData;
  const salaryValues = calculateSalaryValues({
    ...formData,
    finalHourlyRate: hourlyRateData.finalRate,
    overtimeHourlyRate: hourlyRateData.overtimeRate
  });
  
  const expensesTotal = calculateExpensesTotal(expenses);
  const finalNetSalary = salaryValues.netSalary + expensesTotal;

  return {
    employeeName,
    month,
    year,
    hourlyRateData: {
      baseRate: hourlyRateData.baseRate,
      finalRate: hourlyRateData.finalRate,
      overtimeRate: hourlyRateData.overtimeRate
    },
    ...salaryValues,
    comments,
    expenses,
    expensesTotal,
    netSalary: finalNetSalary
  };
}
