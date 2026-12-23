// src/services/suppliers/import.js
import * as apiSuppliers from '../api/suppliersApi.js';
import { findOrCreateSupplier, createSupplierInvoice } from './core.js';
import { validateExcelRow, parseExcelDate, cleanString, compareInvoiceData } from './validation.js';
import { checkForDuplicateInvoice } from './duplicates.js';
import { computeInvoiceTotals } from '../../utils/invoiceCalculations.js';

/**
 * Importación masiva desde Excel con tracking detallado
 */
export async function importSupplierInvoicesFromExcel(excelData, progressCallback = null) {
  const results = {
    success: [],
    errors: [],
    created_suppliers: [],
    import_batch_id: crypto.randomUUID(),
    // Contadores detallados
    counters: {
      total: excelData.length,
      processed: 0,
      success: 0,
      errors: 0,
      duplicates_skipped: 0,
      duplicates_with_new_number: 0,
      validation_errors: 0,
      supplier_creation_errors: 0,
      duplicate_conflicts: 0
    }
  };

  // Para informar como creados solo los proveedores que no estaban antes de importar.
  const { data: existingSuppliers } = await apiSuppliers.getSuppliers();
  const knownSuppliers = new Set((existingSuppliers || []).map(s => s.id));

  // Notificar progreso inicial
  if (progressCallback) {
    progressCallback({
      current: 0,
      total: excelData.length,
      stage: `Iniciando procesamiento de ${excelData.length} facturas...`,
      counters: results.counters
    });
  }
  
  try {
    for (let i = 0; i < excelData.length; i++) {
      const row = excelData[i];
      const rowIndex = i + 2; // Considerando que la fila 1 son headers
      
      // Notificar progreso cada 10 filas o en facturas importantes
      if (progressCallback && (i % 10 === 0 || i === excelData.length - 1)) {
        progressCallback({
          current: i + 1,
          total: excelData.length,
          stage: `Procesando factura ${i + 1} de ${excelData.length}...`,
          counters: results.counters
        });
      }
      
      // Validar fila
      const validationErrors = validateExcelRow(row, rowIndex);
      if (validationErrors.length > 0) {
        logError(`❌ Error en fila ${rowIndex}:`, {
          proveedor: row.proveedor,
          fecha: row.fecha,
          nro_factura: row.nro_factura,
          errores: validationErrors
        });
        
        results.errors.push({
          row: rowIndex,
          data: row,
          errors: validationErrors
        });
        
        // Incrementar contadores
        results.counters.validation_errors++;
        results.counters.errors++;
        results.counters.processed++;
        continue;
      }
      
      try {
        // Procesar la fila individual
        const rowResult = await processExcelRow(row, rowIndex, results, knownSuppliers);
        
        if (rowResult.success) {
          results.success.push(rowResult.data);
          results.counters.success++;
        } else {
          results.errors.push(rowResult.error);
          results.counters.errors++;
          
          // Incrementar contadores específicos según el tipo de error
          if (rowResult.errorType === 'supplier_creation') {
            results.counters.supplier_creation_errors++;
          } else if (rowResult.errorType === 'duplicate_conflict') {
            results.counters.duplicate_conflicts++;
          }
        }
        
        results.counters.processed++;
        
      } catch (error) {
        logError(`❌ Error inesperado en fila ${rowIndex}:`, {
          proveedor: row.proveedor,
          nro_factura: row.nro_factura,
          error: error.message,
          stack: error.stack
        });
        
        results.errors.push({
          row: rowIndex,
          data: row,
          errors: [`Error inesperado: ${error.message}`]
        });
        
        results.counters.errors++;
        results.counters.processed++;
      }
    }
    
    // Notificar progreso final
    if (progressCallback) {
      progressCallback({
        current: excelData.length,
        total: excelData.length,
        stage: 'Importación completada',
        counters: results.counters,
        completed: true
      });
    }
    
    return results;
  } catch (error) {
    return {
      success: [],
      errors: [{ row: 0, data: {}, errors: [`Error general: ${error.message}`] }],
      created_suppliers: [],
      import_batch_id: null,
      counters: results.counters
    };
  }
}

/**
 * Procesar una fila individual del Excel
 */
async function processExcelRow(row, rowIndex, results, knownSuppliers) {
  // Buscar o crear proveedor
  const proveedorLimpio = cleanString(row.proveedor);
  const supplierResult = await findOrCreateSupplier(proveedorLimpio);
  
  if (supplierResult.error) {
    logError(`❌ Error creando proveedor en fila ${rowIndex}:`, {
      proveedor: proveedorLimpio,
      error: supplierResult.error,
      data: row
    });
    
    return {
      success: false,
      error: {
        row: rowIndex,
        data: row,
        errors: [`Error creando proveedor: ${supplierResult.error}`]
      },
      errorType: 'supplier_creation'
    };
  }
  
  // Trackear nuevos proveedores
  if (!knownSuppliers.has(supplierResult.data.id)) {
    knownSuppliers.add(supplierResult.data.id);
    results.created_suppliers.push(supplierResult.data);
  }
  
  // Procesar fecha
  const fechaProcesada = parseExcelDate(row.fecha);
  if (!fechaProcesada) {
    logError(`❌ Error procesando fecha en fila ${rowIndex}:`, {
      proveedor: row.proveedor,
      fecha_original: row.fecha,
      nro_factura: row.nro_factura
    });
    
    return {
      success: false,
      error: {
        row: rowIndex,
        data: row,
        errors: [`Error procesando fecha: ${row.fecha}`]
      },
      errorType: 'validation'
    };
  }
  
  // Calcular montos y datos de la factura
  const invoiceData = calculateInvoiceData(row, supplierResult.data.id, fechaProcesada, results.import_batch_id);
  
  // Verificar duplicados antes de crear
  const duplicateResult = await handleDuplicates(row, rowIndex, proveedorLimpio, fechaProcesada, invoiceData, results);
  
  if (duplicateResult.handled) {
    return duplicateResult.result;
  }
  
  // Crear factura (no es duplicado o no existe)
  const invoiceResult = await createSupplierInvoice(invoiceData);
  
  if (invoiceResult.error) {
    return await handleCreateError(invoiceResult.error, row, rowIndex, supplierResult.data.id, fechaProcesada, invoiceData);
  }
  
  return {
    success: true,
    data: {
      row: rowIndex,
      data: invoiceResult.data
    }
  };
}

/**
 * Calcular datos de la factura desde una fila de Excel
 */
function calculateInvoiceData(row, supplierId, fechaProcesada, batchId) {
  const netAmount = parseFloat(row.monto_factura) || 0;
  const iva_percentage = parseFloat(row.monto_iv) !== 0 ? parseFloat(row.iva_percentage) || 0 : 0;
  // Si la fila trae el porcentaje pero no el importe, se calcula.
  const { iva: iva_amount } = computeInvoiceTotals({ net_amount: netAmount, iva_percentage, iva_amount: row.monto_iv });
  const discount = parseFloat(row.dcto) || 0;
  const otherCharges = parseFloat(row.otros) || 0;
  
  // Calcular ingresos brutos solo si está especificado en el Excel
  const applyGrossIncome = (
    row.apply_gross_income === true ||
    row.apply_gross_income === 'true' || 
    row.apply_gross_income === '1' ||
    row.aplica_ingresos_brutos === true ||
    row.aplica_ingresos_brutos === 'true' ||
    row.aplica_ingresos_brutos === '1'
  ) || (parseFloat(row.ingresos_brutos) || 0) > 0;
  
  const grossIncomePercentage = parseFloat(row.gross_income_percentage || row.porcentaje_ingresos_brutos) || 4.0;
  const grossIncome = applyGrossIncome && netAmount > 0 
    ? (parseFloat(row.ingresos_brutos) || (netAmount * (grossIncomePercentage / 100.0)))
    : 0;
  
  // Procesar estado de pago y fecha de pago
  const paymentStatus = row.payment_status || 'A pagar';
  let paymentDate = null;
  
  // Si se proporciona fecha de pago, procesarla
  if (row.payment_date) {
    paymentDate = parseExcelDate(row.payment_date);
  }
  
  // Si el estado es "Pagado" pero no hay fecha, usar la fecha de la factura
  if (paymentStatus === 'Pagado' && !paymentDate) {
    paymentDate = fechaProcesada;
  }
  
  // Si el estado NO es "Pagado", no debe haber fecha de pago
  if (paymentStatus !== 'Pagado') {
    paymentDate = null;
  }
  
  return {
    supplier_id: supplierId,
    invoice_number: cleanString(row.nro_factura),
    invoice_date: fechaProcesada,
    net_amount: netAmount,
    iva_percentage: iva_percentage,
    iva_amount: iva_amount,
    gross_income: grossIncome,
    apply_gross_income: applyGrossIncome,
    gross_income_percentage: grossIncomePercentage,
    discount: discount,
    other_charges: otherCharges,
    payment_status: paymentStatus,
    payment_date: paymentDate,
    import_batch_id: batchId
  };
}

/**
 * Manejar duplicados durante la importación
 */
async function handleDuplicates(row, rowIndex, proveedorLimpio, fechaProcesada, invoiceData, results) {
  const duplicateCheck = await checkForDuplicateInvoice(
    proveedorLimpio,
    cleanString(row.nro_factura),
    fechaProcesada
  );
  
  if (duplicateCheck.error) {
    logError(`❌ Error verificando duplicados en fila ${rowIndex}:`, {
      proveedor: proveedorLimpio,
      nro_factura: row.nro_factura,
      fecha: fechaProcesada,
      error: duplicateCheck.error
    });
    
    return {
      handled: true,
      result: {
        success: false,
        error: {
          row: rowIndex,
          data: row,
          errors: [`Error verificando duplicados: ${duplicateCheck.error}`]
        },
        errorType: 'duplicate_check'
      }
    };
  }
  
  if (duplicateCheck.exists) {
    // Crear datos para comparación usando la nueva estructura
    const newInvoiceData = {
      net_amount: invoiceData.net_amount,
      iva_amount: invoiceData.iva_amount,
      discount: invoiceData.discount,
      other_charges: invoiceData.other_charges
    };
    
    const comparison = compareInvoiceData(duplicateCheck.existingInvoice, newInvoiceData);
    
    if (comparison.identical) {
      
      results.counters.duplicates_skipped++;
      
      return {
        handled: true,
        result: {
          success: true,
          data: {
            row: rowIndex,
            data: {
              ...duplicateCheck.existingInvoice,
              status: 'duplicate_skipped',
              message: 'Factura idéntica ya existe, omitida automáticamente'
            }
          }
        }
      };
    } else {
      // Factura diferente - generar nuevo número automáticamente
      const newNumber = await generateUniqueInvoiceNumber(row.nro_factura, proveedorLimpio, fechaProcesada);
      
      if (newNumber) {
        row.nro_factura = newNumber;
        invoiceData.invoice_number = newNumber;
        results.counters.duplicates_with_new_number++;
        
      } else {
        return {
          handled: true,
          result: {
            success: false,
            error: {
              row: rowIndex,
              data: row,
              errors: ['No se pudo generar número de factura único después de 100 intentos'],
              type: 'number_generation_failed'
            },
            errorType: 'duplicate_conflict'
          }
        };
      }
    }
  }
  
  return { handled: false };
}

/**
 * Generar un número único de factura
 */
async function generateUniqueInvoiceNumber(originalNumber, proveedorLimpio, fechaProcesada) {
  const baseNumber = parseInt(cleanString(originalNumber)) || 0;
  let newNumber = baseNumber + 1;
  let attempts = 0;
  const maxAttempts = 100;
  
  while (attempts < maxAttempts) {
    const numberCheck = await checkForDuplicateInvoice(
      proveedorLimpio,
      newNumber.toString(),
      fechaProcesada
    );
    
    if (!numberCheck.exists) {
      return newNumber.toString();
    }
    
    newNumber++;
    attempts++;
  }
  
  return null;
}

/**
 * Manejar errores durante la creación de facturas
 */
async function handleCreateError(error, row, rowIndex, supplierId, fechaProcesada, invoiceData) {
  // Verificar si es error de duplicado
  // 'Ya existe un registro…' es el 409 del server (DUPLICATE_MESSAGE en
  // server/middleware/errors.js); los otros dos, los textos crudos de antes.
  const isDuplicateError = error.includes('Ya existe un registro con esos datos') ||
    error.includes('duplicate key value violates unique constraint') || error.includes('Duplicate entry');
  if (isDuplicateError) {
    try {
      let existingInvoice = null;
      const { data } = await apiSuppliers.checkForDuplicateInvoice(supplierId, cleanString(row.nro_factura), fechaProcesada);
      existingInvoice = data ? [data] : [];

      if (existingInvoice && existingInvoice.length > 0) {
        const newInvoiceData = {
          net_amount: invoiceData.net_amount,
          iva_amount: invoiceData.iva_amount,
          discount: invoiceData.discount,
          other_charges: invoiceData.other_charges
        };
        
        const comparison = compareInvoiceData(existingInvoice[0], newInvoiceData);
        
        return {
          success: false,
          error: {
            row: rowIndex,
            data: row,
            errors: ['Factura duplicada detectada durante inserción - Requiere revisión'],
            type: 'duplicate_conflict',
            duplicateInfo: {
              existing: existingInvoice[0],
              new: invoiceData, // completa: al actualizar se manda entera
              differences: comparison.differences,
              canUpdate: true
            }
          },
          errorType: 'duplicate_conflict'
        };
      }
    } catch (searchError) {
      return {
        success: false,
        error: {
          row: rowIndex,
          data: row,
          errors: [`Factura duplicada - Error de búsqueda: ${searchError.message}`]
        },
        errorType: 'duplicate_conflict'
      };
    }
  }
  
  return {
    success: false,
    error: {
      row: rowIndex,
      data: row,
      errors: [`Error creando factura: ${error}`]
    },
    errorType: 'create_error'
  };
}

/**
 * Utilidades de logging
 */
function logError(message, data) {
  console.error(message, data);
}

