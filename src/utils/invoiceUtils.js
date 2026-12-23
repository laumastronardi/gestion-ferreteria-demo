/**
 * Utilidades para formateo de datos de facturas
 */
import { calculateInvoiceType } from '../services/suppliers/types.js';
import { computeInvoiceTotals } from './invoiceCalculations.js';

export const formatDateForInput = (dateValue) => {
  if (!dateValue) return '';
  
  try {
    // Si es un objeto Date
    if (dateValue instanceof Date) {
      return dateValue.toISOString().split('T')[0];
    }
    
    // Si es string, intentar parsearlo
    if (typeof dateValue === 'string') {
      const trimmedDate = dateValue.trim();
      // Formato ISO (YYYY-MM-DDTHH:mm:ss.sssZ) - común desde bases de datos
      if (trimmedDate.includes('T')) {
        return trimmedDate.split('T')[0];
      }
      // Formato DD/MM/YYYY
      if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmedDate)) {
        const [day, month, year] = trimmedDate.split('/');
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      }
      // Formato YYYY-MM-DD
      if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmedDate)) {
        return trimmedDate;
      }
    }
    
    // Si es número (fecha serial de Excel)
    if (typeof dateValue === 'number') {
      const excelEpoch = new Date(1900, 0, 1);
      const jsDate = new Date(excelEpoch.getTime() + (dateValue - 1) * 24 * 60 * 60 * 1000);
      return jsDate.toISOString().split('T')[0];
    }
    
    return '';
  } catch (error) {
    return '';
  }
};

// Nueva función para enriquecer facturas con cálculos dinámicos
export const enrichInvoiceWithCalculations = (invoice) => {
  if (!invoice) return invoice;
  
  // Función auxiliar para calcular valores dinámicamente
  const calculateFields = (inv) => {
    const { iva: ivaAmount, grossIncome, grossIncomePct, total: totalAmount } = computeInvoiceTotals(inv);
    // MySQL devuelve apply_gross_income como 1/0, aceptar también true/'true'/'1'
    const applyGrossIncome = [true, 'true', 1, '1'].includes(inv.apply_gross_income);

    // Campos de compatibilidad legacy
    const iva21 = (inv.iva_percentage === 21) ? ivaAmount : 0;
    const iva105 = (inv.iva_percentage === 10.5) ? ivaAmount : 0;
    
    return {
      iva_amount: ivaAmount,
      gross_income: grossIncome,
      total_amount: totalAmount,
      invoice_type: calculateInvoiceType(inv.net_amount),
      apply_gross_income: applyGrossIncome,
      gross_income_percentage: grossIncomePct,
      // Campos legacy para compatibilidad
      iva_21: iva21,
      iva_10_5: iva105
    };
  };
  
  if (Array.isArray(invoice)) {
    return invoice.map(inv => ({
      ...inv,
      ...calculateFields(inv)
    }));
  }
  
  return {
    ...invoice,
    ...calculateFields(invoice)
  };
};
