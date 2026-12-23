// src/utils/excel/ExcelDataProcessor.js
import { formatCurrency, parseNumericValue } from '../salary';

// Posición de los importes dentro de cada fila: [detalle, '', '', '', remuneración, descuento]
const COLUMNA_REMUNERACION = 4;
const COLUMNA_DESCUENTO = 5;

/**
 * Pasa un importe a número con dos decimales. Los importes van al Excel como números (no como texto)
 * para que se puedan sumar. Los que vienen de la base llegan como texto ("30000.00"), por eso se convierten.
 */
const importe = (valor) => Math.round(parseNumericValue(valor) * 100) / 100;

// Un extra guardado sin descripción no tiene que hacer fallar toda la exportación.
const descripcionDe = (expense) => (expense.description || 'Extra').toUpperCase();

const sumarColumna =(filas, columna) => importe(filas.reduce((suma, fila) => suma + (fila[columna] || 0), 0));

/**
 * Procesa y calcula los datos para el Excel
 */
export class ExcelDataProcessor {
  constructor(summaryData) {
    this.summaryData = summaryData;
  }

  /**
   * Genera los conceptos salariales usando datos dinámicos separados
   */
  generateSalaryConcepts() {
    const { 
      hourlyRateData, 
      worked, 
      regularPay, 
      overtime, 
      overtimePay, 
      sunday, 
      holiday,
      sundayPay,
      holidayPay,
      positiveExpensesTotal 
    } = this.summaryData;
    
    const concepts = [
      [`VALOR POR HORA - ${formatCurrency(hourlyRateData?.finalRate || 0)}`, '', '', '', null, null],
      [`VALOR HORA EXTRA - ${formatCurrency(hourlyRateData?.overtimeRate || 0)}`, '', '', '', null, null],
      [`HORAS TRABAJADAS - ${worked || 0} HS`, '', '', '', importe(regularPay), null],
    ];

    // Agregar horas extras solo si existen
    if (overtime > 0) {
      concepts.push([`HORAS EXTRAS - ${overtime || 0} HS`, '', '', '', importe(overtimePay), null]);
    }

    // Agregar domingos separados de feriados
    if (sunday > 0) {
      concepts.push([`DOMINGOS - ${sunday || 0} DIAS (2x)`, '', '', '', importe(sundayPay), null]);
    }

    if (holiday > 0) {
      concepts.push([`FERIADOS - ${holiday || 0} DIAS (1x)`, '', '', '', importe(holidayPay), null]);
    }

    // Agregar gastos positivos como conceptos de pago
    if (this.summaryData.expenses && this.summaryData.expenses.length > 0) {
      this.summaryData.expenses.forEach(expense => {
        const amount = importe(expense.amount);
        if (amount > 0) {
          concepts.push([descripcionDe(expense), '', '', '', amount, null]);
        }
      });
    }

    return concepts;
  }

  /**
   * Genera las filas de descuentos y gastos extras
   */
  generateDiscounts() {
    const { advances, expenses } = this.summaryData;
    const discounts = [];
    
    // Agregar adelantos si hay
    const adelantos = importe(advances);
    if (adelantos > 0) {
      discounts.push(['ADELANTOS', '', '', '', null, adelantos]);
    }

    // Agregar gastos negativos como descuentos únicamente
    if (expenses && expenses.length > 0) {
      expenses.forEach((expense) => {
        const amount = importe(expense.amount);
        if (amount < 0) {
          // Solo gastos negativos van como descuentos
          discounts.push([descripcionDe(expense), '', '', '', null, Math.abs(amount)]);
        }
      });
    }

    // Si no hay descuentos, agregar una fila vacía para mantener el formato
    if (discounts.length === 0) {
      discounts.push(['', '', '', '', null, null]);
    }

    return discounts;
  }

  /**
   * Calcula los subtotales y el sueldo a cobrar
   */
  calculateTotals() {
    // Los subtotales se suman de las mismas filas que muestra el Excel, así siempre coinciden con lo que
    // se ve. Antes se usaba totalSalary, que en los recibos del historial incluye los extras positivos y
    // en los de la calculadora no: el mismo recibo daba subtotales distintos según desde dónde se exportaba.
    const totalRemuneracion = sumarColumna(this.generateSalaryConcepts(), COLUMNA_REMUNERACION);
    const totalDescuentos = sumarColumna(this.generateDiscounts(), COLUMNA_DESCUENTO);

    return {
      totalRemuneracion,
      totalDescuentos,
      // Sale de los subtotales y no de netSalary: cada fila va redondeada a centavos, y el neto redondeado
      // por separado puede quedar a un centavo de la resta que se ve en el Excel.
      sueldoNetoReal: importe(totalRemuneracion - totalDescuentos)
    };
  }

  /**
   * Obtiene información del empleado y período
   */
  getEmployeeInfo(employeeName) {
    const { month, year } = this.summaryData;
    return {
      employeeName,
      period: `${month} ${year}`
    };
  }

  /**
   * Obtiene comentarios si los hay
   */
  getComments() {
    return this.summaryData.comments || null;
  }

  /**
   * Genera datos de debug para desarrollo
   */
  getDebugData() {
    const { worked, overtime, weekend, regularPay, overtimePay, weekendPay, hourlyRateData, totalSalary, netSalary } = this.summaryData;
    
    return {
      worked,
      overtime,
      weekend,
      regularPay,
      overtimePay,
      weekendPay,
      hourlyRate: hourlyRateData?.finalRate,
      totalSalary,
      netSalary
    };
  }
}
