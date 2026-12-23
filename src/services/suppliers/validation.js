// src/services/suppliers/validation.js

/**
 * Función auxiliar para convertir fechas de Excel
 */
export function parseExcelDate(dateValue) {
  if (!dateValue) return null;
  
  try {
    // Si ya es un objeto Date
    if (dateValue instanceof Date) {
      if (!isNaN(dateValue.getTime())) {
        return dateValue.toISOString().split('T')[0];
      }
      return null;
    }
    
    // Si es un número (fecha serial de Excel)
    if (typeof dateValue === 'number' && !isNaN(dateValue)) {
      // Verificar que sea un número razonable para fecha (entre 1900 y 2100)
      if (dateValue > 0 && dateValue < 100000) {
        const excelEpoch = new Date(1900, 0, 1);
        const jsDate = new Date(excelEpoch.getTime() + (dateValue - 1) * 24 * 60 * 60 * 1000);
        if (!isNaN(jsDate.getTime())) {
          return jsDate.toISOString().split('T')[0];
        }
      }
    }
    
    // Si es string, intentar parsearlo
    if (typeof dateValue === 'string') {
      const trimmedDate = dateValue.trim();
      if (trimmedDate === '') return null;
      
      // Intentar varios formatos
      const formats = [
        /^\d{1,2}\/\d{1,2}\/\d{4}$/, // DD/MM/YYYY o D/M/YYYY
        /^\d{4}-\d{1,2}-\d{1,2}$/, // YYYY-MM-DD
        /^\d{1,2}-\d{1,2}-\d{4}$/, // DD-MM-YYYY
        /^\d{1,2}\/\d{1,2}\/\d{2}$/, // DD/MM/YY
      ];
      
      if (formats.some(format => format.test(trimmedDate))) {
        // Para formato DD/MM/YYYY, convertir a formato ISO antes de crear Date
        let dateForParsing = trimmedDate;
        if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmedDate)) {
          const [day, month, year] = trimmedDate.split('/');
          dateForParsing = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
        }
        
        const parsedDate = new Date(dateForParsing);
        if (!isNaN(parsedDate.getTime())) {
          return parsedDate.toISOString().split('T')[0];
        }
      }
      
      // Último intento: usar Date() directamente
      const lastTryDate = new Date(trimmedDate);
      if (!isNaN(lastTryDate.getTime())) {
        return lastTryDate.toISOString().split('T')[0];
      }
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Función auxiliar para limpiar strings
 */
export function cleanString(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

/**
 * Función auxiliar para limpiar números
 */
export function cleanNumber(value) {
  if (value === null || value === undefined || value === '') return '';
  return String(value).trim();
}

/**
 * Validar fila de Excel
 */
export function validateExcelRow(row, rowIndex) {
  const errors = [];
  
  // Validar fecha
  const fechaLimpia = parseExcelDate(row.fecha);
  if (!fechaLimpia) {
    errors.push(`Fila ${rowIndex}: Fecha es requerida o tiene formato inválido`);
  }
  
  // Validar proveedor
  const proveedorLimpio = cleanString(row.proveedor);
  if (!proveedorLimpio) {
    errors.push(`Fila ${rowIndex}: Proveedor es requerido`);
  }
  
  // Validar número de factura (aceptar números y formato de fecha DDMMYY)
  const nroFacturaLimpio = cleanNumber(row.nro_factura);
  if (!nroFacturaLimpio) {
    errors.push(`Fila ${rowIndex}: Número de factura es requerido`);
  } else if (!/^[\d]+$/.test(nroFacturaLimpio)) {
    errors.push(`Fila ${rowIndex}: Número de factura debe contener solo números`);
  }
  
  // Puede ser negativo: es una nota de crédito
  const montoNeto = parseFloat(row.monto_factura) || 0;
  
  if (montoNeto === 0) {
    errors.push(`Fila ${rowIndex}: El monto neto tiene que ser distinto de 0`);
  }
  
  return errors;
}

/**
 * Comparar datos de factura existente vs nueva
 */
export function compareInvoiceData(existingInvoice, newData) {
  const differences = [];
  
  // Campos a comparar - adaptado a la nueva estructura
  const fieldsToCompare = [
    { key: 'net_amount', label: 'Monto neto' },
    { key: 'iva_amount', label: 'Monto IVA' },
    { key: 'discount', label: 'Descuento' },
    { key: 'other_charges', label: 'Otros Cargos' }
  ];
  
  fieldsToCompare.forEach(field => {
    let existingValue = 0;
    let newValue = 0;
    
    if (field.key === 'iva_amount') {
      // Para IVA, necesitamos manejar ambas estructuras
      if (existingInvoice.iva_amount !== undefined) {
        // Nueva estructura
        existingValue = parseFloat(existingInvoice.iva_amount) || 0;
      } else {
        // Estructura legacy
        existingValue = (parseFloat(existingInvoice.iva_21) || 0) + (parseFloat(existingInvoice.iva_10_5) || 0);
      }
      
      if (newData.iva_amount !== undefined) {
        // Nueva estructura
        newValue = parseFloat(newData.iva_amount) || 0;
      } else {
        // Estructura legacy
        newValue = (parseFloat(newData.iva_21) || 0) + (parseFloat(newData.iva_10_5) || 0);
      }
    } else {
      existingValue = parseFloat(existingInvoice[field.key]) || 0;
      newValue = parseFloat(newData[field.key]) || 0;
    }
    
    // Comparar con tolerancia de 0.01 para problemas de redondeo
    if (Math.abs(existingValue - newValue) > 0.01) {
      differences.push({
        field: field.key,
        label: field.label,
        existing: existingValue,
        new: newValue
      });
    }
  });
  
  return {
    identical: differences.length === 0,
    differences
  };
}
