// src/services/dailySalesApi.js
import * as apiDailySales from './api/dailySalesApi.js';

// Métodos de pago disponibles.
// Este es el vocabulario canónico: coincide con los tenders que reporta Clover
// (ver server/services/clover/tenderMap.js). Cambiar un valor acá obliga a migrar
// los datos existentes en daily_sales.
export const PAYMENT_METHODS = {
  efectivo: 'efectivo',
  debito: 'debito',
  credito: 'credito',
  transferencia: 'transferencia',
  qr_digital: 'qr_digital',
  prepaga: 'prepaga',
  otros: 'otros'
};

export const PAYMENT_METHOD_LABELS = {
  efectivo: 'Efectivo',
  debito: 'Débito',
  credito: 'Crédito',
  transferencia: 'Transferencia',
  qr_digital: 'QR/Digital',
  prepaga: 'Prepaga',
  otros: 'Otros'
};

// Tipos de tarjeta/servicio disponibles.
// 'billetera' es el QR cobrado con billetera virtual: Clover informa cardType
// 'OTHER' sin decir cuál (MODO, MercadoPago, Cuenta DNI...), así que es lo único
// que se puede afirmar. Distingue esas ventas del QR pagado con tarjeta.
export const CARD_TYPES = {
  visa: 'visa',
  mastercard: 'mastercard',
  billetera: 'billetera',
  mercadopago: 'mercadopago'
};

export const CARD_TYPE_LABELS = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  billetera: 'Billetera',
  mercadopago: 'MercadoPago'
};

/**
 * Única regla que separa efectivo de "tarjeta/digital" en todas las métricas.
 *
 * Antes cada lugar tenía su propia lista: los KPIs enumeraban
 * ['debito','credito','transferencia','qr_digital'] y dejaban 'otros' fuera de
 * los dos totales, mientras que el gráfico temporal contaba como tarjeta todo lo
 * que no fuera efectivo. Resultado: los totales no cerraban entre sí. Con esta
 * función el criterio es uno solo, y cualquier método nuevo (prepaga, o el que
 * venga) entra automáticamente donde corresponde.
 */
export function isCashPayment(paymentMethod) {
  return paymentMethod === PAYMENT_METHODS.efectivo;
}

/**
 * Obtener ventas diarias con filtros
 */
export async function getDailySales(filters = {}) {
  return apiDailySales.getDailySales(filters);
}

/**
 * Crear una venta diaria
 */
export async function createDailySale(saleData) {
  return apiDailySales.createDailySale(saleData);
}

/**
 * Crear múltiples ventas en lote
 */
export async function createBulkDailySales(salesData) {
  return apiDailySales.createBulkDailySales(salesData);
}

/**
 * Actualizar una venta diaria
 */
export async function updateDailySale(id, saleData) {
  return apiDailySales.updateDailySale(id, saleData);
}

/**
 * Eliminar una venta diaria
 */
export async function deleteDailySale(id) {
  return apiDailySales.deleteDailySale(id);
}

/**
 * Verificar si ya existe una venta con la misma fecha, monto y método de pago
 */
async function checkForDuplicateSale(date, amount, paymentMethod) {
  return apiDailySales.checkForDuplicateSale(date, amount, paymentMethod);
}

/**
 * Helper para reintentar operaciones con errores de red
 */
async function retryOperation(operation, maxRetries = 3, delay = 1000, retryCallback = null) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const isNetworkError = error.message?.includes('Failed to fetch') || 
                            error.message?.includes('network') ||
                            error.code === 'PGRST301' ||
                            error.code === '';

      if (isNetworkError && attempt < maxRetries) {
        console.warn(`🔄 Reintento ${attempt}/${maxRetries} después de error de red:`, error.message);
        
        // Llamar callback de reintento si existe
        if (retryCallback) {
          retryCallback(attempt, maxRetries);
        }
        
        await new Promise(resolve => setTimeout(resolve, delay * attempt));
        continue;
      }
      throw error;
    }
  }
}

/**
 * Helper para procesar en lotes pequeños y evitar sobrecargar la conexión
 */
async function processBatch(items, batchSize = 50, processor) {
  const results = [];
  
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    
    
    const batchResults = await Promise.all(
      batch.map(async (item, index) => {
        const globalIndex = i + index;
        return await processor(item, globalIndex);
      })
    );
    
    results.push(...batchResults);
    
    // Pequeña pausa entre lotes para no sobrecargar
    if (i + batchSize < items.length) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  
  return results;
}

/**
 * Importar ventas desde Excel con validación de duplicados y manejo robusto de errores
 */
export async function importDailySalesFromExcel(salesData, progressCallback = null) {
  try {
    
    
    const results = {
      imported: [],
      skipped: [],
      errors: []
    };

    // Procesar en lotes para evitar sobrecargar la conexión
    const processItem = async (sale, globalIndex) => {
      try {
        const i = globalIndex;
        
        // Reportar progreso del item actual
        if (progressCallback) {
          progressCallback({
            type: 'item_start',
            itemIndex: i,
            total: salesData.length,
            status: `Procesando venta ${i + 1}/${salesData.length}...`
          });
        }
        
        // Validar datos básicos
        if (!sale.date || !sale.amount || !sale.payment_method) {
          return {
            type: 'error',
            index: i + 1,
            data: sale,
            reason: 'Datos incompletos: fecha, monto o método de pago faltante'
          };
        }

        const amount = parseFloat(sale.amount);
        if (isNaN(amount) || amount <= 0) {
          return {
            type: 'error',
            index: i + 1,
            data: sale,
            reason: 'Monto inválido'
          };
        }

        // **VALIDACIÓN DE DUPLICADOS** con reintentos
        const duplicateCheck = await retryOperation(async () => {
          return await checkForDuplicateSale(sale.date, amount, sale.payment_method);
        }, 3, 1000, (attempt, maxRetries) => {
          // Callback de reintento
          if (progressCallback) {
            progressCallback({
              type: 'retry',
              itemIndex: i,
              attempt,
              maxRetries,
              status: `Reintentando verificación de duplicados - Intento ${attempt}/${maxRetries}...`
            });
          }
        });

        if (duplicateCheck.exists) {
          
          return {
            type: 'skipped',
            index: i + 1,
            data: sale,
            reason: `Ya existe una venta con la misma fecha (${sale.date}), monto ($${amount}) y método de pago (${sale.payment_method})`,
            existingSale: duplicateCheck.existingSale
          };
        }

        // No es duplicado, proceder con la inserción con reintentos
        const validatedSale = {
          date: sale.date,
          amount: amount,
          payment_method: sale.payment_method
        };

        // Solo agregar card_type si está presente
        if (sale.card_type) {
          validatedSale.card_type = sale.card_type;
        }

        const insertResult = await retryOperation(async () => {
          const { data, error } = await createDailySale(validatedSale);
          if (error) throw new Error(error);
          return data;
        }, 3, 1000, (attempt, maxRetries) => {
          // Callback de reintento para inserción
          if (progressCallback) {
            progressCallback({
              type: 'retry',
              itemIndex: i,
              attempt,
              maxRetries,
              status: `Reintentando inserción - Intento ${attempt}/${maxRetries}...`
            });
          }
        });

        return {
          type: 'imported',
          index: i + 1,
          data: insertResult
        };

      } catch (error) {
        console.error(`❌ Error en fila ${globalIndex + 1}:`, {
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint,
          sale: sale
        });
        
        return {
          type: 'error',
          index: globalIndex + 1,
          data: sale,
          reason: `${error.message}${error.code ? ` (Código: ${error.code})` : ''}`,
          errorDetails: {
            code: error.code,
            details: error.details,
            hint: error.hint
          }
        };
      }
    };

    // Procesar todos los items en lotes con progreso
    const batchProcessor = async (items, batchSize = 25, processor) => {
      const results = [];
      
      for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        const batchNumber = Math.floor(i/batchSize) + 1;
        const totalBatches = Math.ceil(items.length/batchSize);
        
        // Reportar progreso del lote
        if (progressCallback) {
          progressCallback({
            type: 'batch_start',
            batchNumber,
            totalBatches,
            batchSize: batch.length,
            status: `Procesando lote ${batchNumber}/${totalBatches}...`
          });
        }
        
        const batchResults = await Promise.all(
          batch.map(async (item, index) => {
            const globalIndex = i + index;
            return await processor(item, globalIndex);
          })
        );
        
        results.push(...batchResults);
        
        // Pequeña pausa entre lotes para no sobrecargar
        if (i + batchSize < items.length) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
      
      return results;
    };

    const allResults = await batchProcessor(salesData, 25, processItem);

    // Separar resultados por tipo
    allResults.forEach(result => {
      switch (result.type) {
        case 'imported':
          results.imported.push({
            index: result.index,
            data: result.data
          });
          break;
        case 'skipped':
          results.skipped.push({
            index: result.index,
            data: result.data,
            reason: result.reason,
            existingSale: result.existingSale
          });
          break;
        case 'error':
          results.errors.push({
            index: result.index,
            data: result.data,
            reason: result.reason,
            errorDetails: result.errorDetails
          });
          break;
      }
    });

    // Retornar datos importados y resumen
    const importedData = results.imported.map(item => item.data);
    
    return { 
      data: importedData, 
      error: null,
      summary: {
        total: salesData.length,
        imported: results.imported.length,
        skipped: results.skipped.length,
        errors: results.errors.length,
        details: results
      }
    };
  } catch (error) {
    console.error('Error importing daily sales:', error);
    return { data: null, error: error.message };
  }
}

/**
 * Obtener resumen de ventas por día
 */
export async function getDailySalesSummary(filters = {}) {
  const { data } = await apiDailySales.getDailySales(filters);
  const summary = {};
  (data || []).forEach(sale => {
    const dateKey = sale.date;
    if (!summary[dateKey]) {
      summary[dateKey] = { date: dateKey, efectivo: 0, debito: 0, credito: 0, transferencia: 0, qr_digital: 0, prepaga: 0, otros: 0, total_amount: 0, total_transactions: 0 };
    }
    if (!summary[dateKey][sale.payment_method]) summary[dateKey][sale.payment_method] = 0;
    summary[dateKey][sale.payment_method] += parseFloat(sale.amount);
    summary[dateKey].total_amount += parseFloat(sale.amount);
    summary[dateKey].total_transactions += 1;
  });
  return { data: Object.values(summary).sort((a, b) => new Date(b.date) - new Date(a.date)), error: null };
}
