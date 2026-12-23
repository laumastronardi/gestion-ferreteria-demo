import React, { useState, useEffect } from 'react';
import { Button } from '../ui/Button';
import { useSupplierInvoices } from '../../hooks/useSupplierInvoices';
import DuplicateComparisonModal from './DuplicateComparisonModal';
import { computeInvoiceTotals } from '../../utils/invoiceCalculations';
import { buildCorrectedInvoice, rowToForm } from './errorCorrection';

const ErrorCorrectionWizard = ({ errors, onClose, onCorrect }) => {
  const [currentErrorIndex, setCurrentErrorIndex] = useState(0);
  const [formData, setFormData] = useState(() => rowToForm({}));
  const [loading, setLoading] = useState(false);
  const [correctedCount, setCorrectedCount] = useState(0);
  const [showDuplicateComparison, setShowDuplicateComparison] = useState(false);
  const [currentDuplicateInfo, setCurrentDuplicateInfo] = useState(null);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0, processing: false });
  const { suppliers, loadSuppliers, addSupplier, addInvoice, editInvoice } = useSupplierInvoices();

  useEffect(() => {
    loadSuppliers();
  }, []);

  useEffect(() => {
    if (errors.length > 0 && currentErrorIndex < errors.length) {
      const currentError = errors[currentErrorIndex];
      
      setFormData(rowToForm(
        currentError.data,
        formatDateForInput(currentError.data.fecha),
        `Corregido desde fila ${currentError.row}`
      ));
    }
  }, [currentErrorIndex, errors]);

  const formatDateForInput = (dateValue) => {
    if (!dateValue) return '';
    
    try {
      // Si es un objeto Date
      if (dateValue instanceof Date) {
        return dateValue.toISOString().split('T')[0];
      }
      
      // Si es string, intentar parsearlo
      if (typeof dateValue === 'string') {
        const trimmedDate = dateValue.trim();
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

  const validateCurrentData = () => {
    const errors = [];
    
    if (!formData.supplier_name?.trim()) {
      errors.push('Proveedor es requerido');
    }
    
    if (formData.invoice_number == null || formData.invoice_number === "") {
      errors.push('Número de factura es requerido');
    } else if (formData.invoice_number && !/^\d+$/.test(formData.invoice_number.toString().trim())) {
      errors.push('Número de factura debe contener solo números');
    }
    
    if (!formData.invoice_date) {
      errors.push('Fecha es requerida');
    }
    
    const netAmount = parseFloat(formData.net_amount) || 0;
    
    if (netAmount === 0) {
      errors.push('El monto neto tiene que ser distinto de 0');
    }
    
    return errors;
  };

  // Función para limpiar y normalizar datos
  const normalizeData = (data) => {
    const normalized = { ...data };
    
    // Limpiar nombre del proveedor
    if (normalized.proveedor) {
      normalized.proveedor = normalized.proveedor.toString().trim();
    }
    
    // Limpiar número de factura - extraer números si es posible
    if (normalized.nro_factura) {
      const invoiceStr = normalized.nro_factura.toString();
      // Si contiene letras pero también números, extraer solo números
      const numbersOnly = invoiceStr.replace(/[^0-9]/g, '');
      if (numbersOnly && numbersOnly.length > 0) {
        normalized.nro_factura = numbersOnly;
      }
    }
    
    // Limpiar montos - remover caracteres no numéricos
    const cleanAmount = (amount) => {
      if (!amount) return 0;
      const str = amount.toString();
      // Remover $ y otros caracteres, mantener números, puntos y signos negativos
      const cleaned = str.replace(/[^0-9.-]/g, '');
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? 0 : parsed;
    };
    
    if (normalized.monto_factura) normalized.monto_factura = cleanAmount(normalized.monto_factura);
    if (normalized.monto_total) normalized.monto_total = cleanAmount(normalized.monto_total);
    if (normalized.iva_21) normalized.iva_21 = cleanAmount(normalized.iva_21);
    if (normalized.iva_10_5) normalized.iva_10_5 = cleanAmount(normalized.iva_10_5);
    if (normalized.dcto) normalized.dcto = cleanAmount(normalized.dcto);
    if (normalized.otros) normalized.otros = cleanAmount(normalized.otros);
    
    return normalized;
  };

  // Función para detectar el tipo de error y sugerir correcciones
  const analyzeError = (error) => {
    const suggestions = [];
    
    if (error.errors?.includes('Número de factura debe contener solo números')) {
      // Intentar extraer números del campo
      const invoiceStr = error.data.nro_factura?.toString() || '';
      const numbersOnly = invoiceStr.replace(/[^0-9]/g, '');
      if (numbersOnly.length > 0) {
        suggestions.push(`Usar solo números: ${numbersOnly}`);
      }
    }
    
    if (error.errors?.includes('Fecha es requerida o tiene formato inválido')) {
      // Analizar el campo fecha para sugerir correcciones
      const fechaStr = error.data.fecha?.toString() || '';
      if (fechaStr.includes('pagado') || fechaStr.includes('transferir')) {
        suggestions.push('Esta parece ser una nota, no una fecha. Usar fecha de vencimiento u otra fecha disponible.');
      } else if (fechaStr.includes('echeq') || fechaStr.includes('ch')) {
        suggestions.push('Fecha de cheque detectada. Convertir a fecha estándar.');
      } else if (fechaStr.includes('/')) {
        suggestions.push('Formato de fecha con barras detectado. Convertir a formato estándar.');
      }
    }
    
    return { ...error, suggestions };
  };

  // Función para aplicar correcciones automáticas
  const autoCorrectData = (error) => {
    const corrected = { ...error.data };
    
    // Auto-corregir número de factura extrayendo solo números (el error llega como "Fila 3: Número de...")
    if (error.errors?.some(e => e.includes('Número de factura debe contener solo números'))) {
      const invoiceStr = corrected.nro_factura?.toString() || '';
      const numbersOnly = invoiceStr.replace(/[^0-9]/g, '');
      if (numbersOnly.length > 0) {
        corrected.nro_factura = numbersOnly;
      }
    }
    
    // Limpiar montos
    const cleanAmount = (amount) => {
      if (!amount) return 0;
      const str = amount.toString();
      const cleaned = str.replace(/[^0-9.-]/g, '');
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? 0 : parsed;
    };
    
    if (corrected.monto_factura) corrected.monto_factura = cleanAmount(corrected.monto_factura);
    if (corrected.monto_total) corrected.monto_total = cleanAmount(corrected.monto_total);
    if (corrected.iva_21) corrected.iva_21 = cleanAmount(corrected.iva_21);
    if (corrected.iva_10_5) corrected.iva_10_5 = cleanAmount(corrected.iva_10_5);
    if (corrected.dcto) corrected.dcto = cleanAmount(corrected.dcto);
    if (corrected.otros) corrected.otros = cleanAmount(corrected.otros);
    
    return corrected;
  };

  // Función para detectar si un error se puede corregir automáticamente
  const canAutoCorrect = (error) => {
    return error.errors?.some(e => 
      e.includes('Número de factura debe contener solo números')
    );
  };

  // Función para detectar errores no corregibles automáticamente
  const isNonCorrectableError = (error) => {
    return error.errors?.some(e => 
      e.includes('Error creando factura: new row for relation') ||
      e.includes('violates check constraint') ||
      e.includes('TypeError: Failed to fetch') ||
      e.includes('Fecha es requerida o tiene formato inválido') ||
      e.includes('Error procesando fecha') ||
      (e.includes('Proveedor es requerido') && !error.data.nro_factura)
    );
  };

  // Función para saltar errores no corregibles
  const handleSkipNonCorrectableErrors = () => {
    let nextIndex = currentErrorIndex + 1;
    
    // Encontrar el próximo error que se pueda corregir
    while (nextIndex < errors.length && isNonCorrectableError(errors[nextIndex])) {
      nextIndex++;
    }
    
    if (nextIndex < errors.length) {
      setCurrentErrorIndex(nextIndex);
    } else {
      // No hay más errores corregibles
      onCorrect(correctedCount);
      onClose();
    }
  };

  // Función para procesar errores autocorregibles en lote (optimizada)
  const handleBatchAutoCorrect = async () => {
    setLoading(true);
    let processed = 0;
    
    try {
      // Pre-procesar todos los errores autocorregibles
      const autoCorrectableErrors = [];
      for (let i = currentErrorIndex; i < errors.length; i++) {
        const error = errors[i];
        if (canAutoCorrect(error) && !isNonCorrectableError(error)) {
          const correctedData = autoCorrectData(error);
          if (correctedData.proveedor && correctedData.nro_factura) {
            autoCorrectableErrors.push({ error, correctedData });
          }
        }
      }

      if (autoCorrectableErrors.length === 0) {
        alert('No hay errores auto-corregibles disponibles.');
        setLoading(false);
        return;
      }

      setBatchProgress({ current: 0, total: autoCorrectableErrors.length, processing: true });

      // Crear un map de proveedores existentes para búsqueda rápida
      const supplierMap = new Map();
      suppliers.forEach(supplier => {
        supplierMap.set(supplier.name.toLowerCase(), supplier.id);
      });

      // Agrupar por proveedor para crear nuevos proveedores en lote
      const newSuppliersNeeded = new Set();
      const invoicesToCreate = [];

      for (const { error, correctedData } of autoCorrectableErrors) {
        const supplierName = (correctedData.proveedor?.toString().trim() || '');
        const supplierKey = supplierName.toLowerCase();
        
        if (!supplierMap.has(supplierKey)) {
          newSuppliersNeeded.add(supplierName);
        }
        
        invoicesToCreate.push({ error, correctedData, supplierName });
      }

      // Crear nuevos proveedores primero
      for (const supplierName of newSuppliersNeeded) {
        try {
          const supplierResult = await addSupplier({ name: supplierName });
          if (supplierResult.success) {
            supplierMap.set(supplierName.toLowerCase(), supplierResult.data.id);
          }
        } catch (err) {
          // Si falla, será manejado a nivel de factura individual
        }
      }

      // Procesar facturas en lotes optimizados
      const batchSize = 20; // Aumentado para mejor rendimiento
      for (let i = 0; i < invoicesToCreate.length; i += batchSize) {
        const batch = invoicesToCreate.slice(i, i + batchSize);
        
        const batchPromises = batch.map(async ({ error, correctedData, supplierName }) => {
          try {
            const supplierId = supplierMap.get(supplierName.toLowerCase());
            if (!supplierId) return false;

            const invoiceData = buildCorrectedInvoice(
              rowToForm(
                correctedData,
                formatDateForInput(correctedData.fecha) || new Date().toISOString().split('T')[0],
                `Auto-corregido desde fila ${error.row}`
              ),
              supplierId
            );

            const result = await addInvoice(invoiceData);
            return result.success;
          } catch (err) {
            return false;
          }
        });

        const results = await Promise.all(batchPromises);
        const batchSuccesses = results.filter(Boolean).length;
        processed += batchSuccesses;
        
        setBatchProgress(prev => ({ 
          ...prev, 
          current: Math.min(prev.current + batch.length, prev.total) 
        }));

        // Pausa mínima entre lotes
        if (i + batchSize < invoicesToCreate.length) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
      }

      setBatchProgress({ current: 0, total: 0, processing: false });
      setCorrectedCount(prev => prev + processed);
      
      // Buscar próximo error no autocorregido
      let nextIndex = currentErrorIndex;
      while (nextIndex < errors.length && 
             (canAutoCorrect(errors[nextIndex]) && !isNonCorrectableError(errors[nextIndex]))) {
        nextIndex++;
      }
      
      if (nextIndex < errors.length) {
        setCurrentErrorIndex(nextIndex);
      } else {
        onCorrect(correctedCount + processed);
        onClose();
      }

      if (processed > 0) {
        alert(`✅ Se procesaron automáticamente ${processed} facturas de ${autoCorrectableErrors.length} intentos.`);
      } else {
        alert('❌ No se pudieron procesar las facturas automáticamente. Revisa manualmente.');
      }
      
    } catch (error) {
      setBatchProgress({ current: 0, total: 0, processing: false });
      alert(`Error en procesamiento automático: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field, value) => {
    // El IVA de la fila deja de valer si cambia de qué se calcula.
    const recalculaIva = field === 'net_amount' || field === 'iva_percentage';
    setFormData(prev => ({ ...prev, [field]: value, ...(recalculaIva && { iva_amount: '' }) }));
  };

  const handleSaveAndNext = async () => {
    const validationErrors = validateCurrentData();
    if (validationErrors.length > 0) {
      alert('Por favor corrige los siguientes errores:\n' + validationErrors.join('\n'));
      return;
    }

    setLoading(true);
    
    try {
      // Buscar o crear proveedor
      let supplierId;
      const existingSupplier = suppliers.find(s => 
        s.name.toLowerCase() === (formData.supplier_name?.toString().trim() || '').toLowerCase()
      );
      
      if (existingSupplier) {
        supplierId = existingSupplier.id;
      } else {
        const supplierResult = await addSupplier({ 
          name: formData.supplier_name?.toString().trim() || ''
        });
        if (!supplierResult.success) {
          throw new Error(supplierResult.error);
        }
        supplierId = supplierResult.data.id;
      }

      const invoiceData = buildCorrectedInvoice(formData, supplierId);

      const result = await addInvoice(invoiceData);
      if (!result.success) {
        throw new Error(result.error);
      }

      // Marcar como corregido
      setCorrectedCount(prev => prev + 1);
      
      // Avanzar al siguiente error
      if (currentErrorIndex < errors.length - 1) {
        setCurrentErrorIndex(prev => prev + 1);
      } else {
        // Terminamos
        onCorrect(correctedCount + 1);
        onClose();
      }
      
    } catch (error) {
      alert(`Error guardando factura: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = () => {
    if (currentErrorIndex < errors.length - 1) {
      setCurrentErrorIndex(prev => prev + 1);
    } else {
      onCorrect(correctedCount);
      onClose();
    }
  };

  const handleUpdateDuplicate = async (invoiceId, newData) => {
    setLoading(true);
    try {
      // El Excel actualiza los importes; el estado de pago y las notas de la app no se tocan.
      const { payment_status, payment_date, notes } = currentDuplicateInfo.existing;
      const result = await editInvoice(invoiceId, { ...newData, payment_status, payment_date, notes });
      if (!result.success) {
        throw new Error(result.error);
      }

      setCorrectedCount(prev => prev + 1);
      setShowDuplicateComparison(false);
      setCurrentDuplicateInfo(null);
      
      // Avanzar al siguiente error
      if (currentErrorIndex < errors.length - 1) {
        setCurrentErrorIndex(prev => prev + 1);
      } else {
        onCorrect(correctedCount + 1);
        onClose();
      }
    } catch (error) {
      alert(`Error actualizando factura: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSkipDuplicate = () => {
    setShowDuplicateComparison(false);
    setCurrentDuplicateInfo(null);
    handleSkip();
  };

  if (errors.length === 0) {
    return null;
  }

  const currentError = errors[currentErrorIndex];
  const { iva, ivaPct, grossIncome, total, discountAmount, subtotal } = computeInvoiceTotals(formData);
  const progress = ((currentErrorIndex + 1) / errors.length) * 100;

  // Calcular estadísticas de errores
  const errorStats = {
    total: errors.length,
    autoCorrectables: errors.filter(canAutoCorrect).length,
    duplicates: errors.filter(e => e.type === 'duplicate_conflict').length,
    constraints: errors.filter(e => e.errors?.some(err => err.includes('violates check constraint'))).length,
    dateErrors: errors.filter(e => e.errors?.some(err => err.includes('Fecha es requerida') || err.includes('Error procesando fecha'))).length,
    supplierErrors: errors.filter(e => e.errors?.some(err => err.includes('Proveedor es requerido'))).length,
    invoiceNumberErrors: errors.filter(e => e.errors?.some(err => err.includes('Número de factura debe contener solo números'))).length,
    fetchErrors: errors.filter(e => e.errors?.some(err => err.includes('TypeError: Failed to fetch'))).length
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header con progreso */}
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
              🔧 Corrigiendo Errores de Importación
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              Factura {currentErrorIndex + 1} de {errors.length} • {correctedCount} corregidas
            </p>
          </div>
          <Button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          >
            ✕
          </Button>
        </div>

        {/* Estadísticas de errores */}
        <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border-l-4 border-blue-500">
          <h3 className="font-semibold text-blue-800 dark:text-blue-200 mb-2">
            📊 Resumen de Errores
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="text-center">
              <div className="font-bold text-green-700 dark:text-green-400">{errorStats.autoCorrectables}</div>
              <div className="text-green-600 dark:text-green-500">Auto-corregibles</div>
            </div>
            <div className="text-center">
              <div className="font-bold text-yellow-700 dark:text-yellow-400">{errorStats.duplicates}</div>
              <div className="text-yellow-600 dark:text-yellow-500">Duplicados</div>
            </div>
            <div className="text-center">
              <div className="font-bold text-red-700 dark:text-red-400">{errorStats.constraints}</div>
              <div className="text-red-600 dark:text-red-500">Constraints DB</div>
            </div>
            <div className="text-center">
              <div className="font-bold text-purple-700 dark:text-purple-400">{errorStats.dateErrors}</div>
              <div className="text-purple-600 dark:text-purple-500">Fechas inválidas</div>
            </div>
          </div>
          <div className="mt-2 text-xs text-blue-700 dark:text-blue-300">
            📝 {errorStats.supplierErrors} proveedores faltantes • 
            🔢 {errorStats.invoiceNumberErrors} números de factura inválidos • 
            🌐 {errorStats.fetchErrors} errores de conexión
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 mb-6">
          <div 
            className="bg-blue-600 h-2 rounded-full transition-all duration-300" 
            style={{ width: `${progress}%` }}
          ></div>
        </div>

        {/* Indicador de progreso en lote */}
        {batchProgress.processing && (
          <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border-l-4 border-blue-500">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-blue-800 dark:text-blue-200">
                🚀 Procesando en lote...
              </span>
              <span className="text-xs text-blue-600 dark:text-blue-400">
                {batchProgress.current} / {batchProgress.total}
              </span>
            </div>
            <div className="w-full bg-blue-200 dark:bg-blue-700 rounded-full h-1.5">
              <div 
                className="bg-blue-600 h-1.5 rounded-full transition-all duration-300" 
                style={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}
              ></div>
            </div>
          </div>
        )}

        {/* Errores de la fila actual */}
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border-l-4 border-red-500">
          <h3 className="font-semibold text-red-800 dark:text-red-200 mb-2">
            📄 Fila {currentError.row} - Errores encontrados:
          </h3>
          <ul className="list-disc list-inside text-sm text-red-700 dark:text-red-300">
            {currentError.errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>

          {/* Sugerencias de corrección automática */}
          {(() => {
            const analyzedError = analyzeError(currentError);
            const canAutoCorrectError = canAutoCorrect(currentError);

            return (
              <div className="mt-3">
                {analyzedError.suggestions?.length > 0 && (
                  <div className="mb-2">
                    <p className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-1">
                      💡 Sugerencias:
                    </p>
                    <ul className="list-disc list-inside text-xs text-blue-700 dark:text-blue-300">
                      {analyzedError.suggestions.map((suggestion, index) => (
                        <li key={index}>{suggestion}</li>
                      ))}
                    </ul>
                  </div>
                )}
                
                {canAutoCorrectError && (
                  <Button
                    onClick={() => {
                      const correctedData = autoCorrectData(currentError);
                      // Lo corregido pisa lo que haya; lo que la fila no trae queda como estaba.
                      const corregido = rowToForm(correctedData, formatDateForInput(correctedData.fecha));
                      setFormData(prev => ({
                        ...prev,
                        ...Object.fromEntries(Object.entries(corregido).filter(([, valor]) => valor !== '')),
                        apply_gross_income: prev.apply_gross_income
                      }));
                    }}
                    className="text-sm bg-green-600 hover:bg-green-700 text-white mr-2"
                  >
                    🔧 Aplicar Corrección Automática
                  </Button>
                )}
              </div>
            );
          })()}
          
          {/* Mostrar información de duplicado si existe */}
          {currentError.duplicateInfo && (
            <div className="mt-3 p-3 bg-yellow-100 dark:bg-yellow-900/30 rounded border-l-2 border-yellow-500">
              <p className="text-sm text-yellow-800 dark:text-yellow-200 font-medium">
                ⚠️ Esta factura ya existe en el sistema con datos diferentes.
              </p>
              <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-1">
                Proveedor: {currentError.duplicateInfo.existing?.supplier_name} | 
                Número: {currentError.duplicateInfo.existing?.invoice_number} | 
                Fecha: {currentError.duplicateInfo.existing?.invoice_date}
              </p>
              <div className="flex gap-2 mt-2">
                <Button
                  onClick={() => {
                    setCurrentDuplicateInfo(currentError.duplicateInfo);
                    setShowDuplicateComparison(true);
                  }}
                  className="text-sm bg-yellow-600 hover:bg-yellow-700 text-white"
                >
                  🔍 Ver Comparación y Actualizar
                </Button>
                <Button
                  onClick={handleSkip}
                  className="text-sm bg-gray-500 hover:bg-gray-600 text-white"
                >
                  ⏭️ Mantener Existente
                </Button>
              </div>
            </div>
          )}
          
          {/* Mostrar información adicional para duplicados */}
          {currentError.type === 'duplicate_conflict' && !currentError.duplicateInfo && (
            <div className="mt-3 p-3 bg-red-100 dark:bg-red-900/30 rounded border-l-2 border-red-500">
              <p className="text-sm text-red-800 dark:text-red-200 font-medium">
                🔄 Duplicado detectado pero sin información de comparación.
              </p>
              <p className="text-xs text-red-700 dark:text-red-300 mt-1">
                Esto puede indicar un error en el procesamiento. Por favor, revise manualmente.
              </p>
            </div>
          )}
        </div>

        {/* Formulario de corrección */}
        <div className="space-y-4">
          {/* Proveedor */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Proveedor *
              </label>
              <input
                type="text"
                value={formData.supplier_name || ''}
                onChange={(e) => handleInputChange('supplier_name', e.target.value)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                placeholder="Nombre del proveedor"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Nro Factura *
              </label>
              <input
                type="text"
                value={formData.invoice_number || ''}
                onChange={(e) => handleInputChange('invoice_number', e.target.value)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                placeholder="Solo números"
              />
            </div>
          </div>

          {/* Fecha */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Fecha *
            </label>
            <input
              type="date"
              value={formData.invoice_date || ''}
              onChange={(e) => handleInputChange('invoice_date', e.target.value)}
              className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>

          {/* Montos */}
          <div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Monto neto (sin IVA)
                <span className="text-xs text-gray-500 dark:text-gray-400 ml-1">
                  (+ facturas, - notas de crédito)
                </span>
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.net_amount || ''}
                onChange={(e) => handleInputChange('net_amount', e.target.value)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                placeholder="0.00 (ej: -100 para nota de crédito)"
              />
            </div>
          </div>

          {/* IVA */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Porcentaje de IVA
              </label>
              <select
                value={formData.iva_percentage || ''}
                onChange={(e) => handleInputChange('iva_percentage', e.target.value)}
                disabled={!formData.net_amount || parseFloat(formData.net_amount) === 0}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed"
              >
                <option value="">Sin IVA</option>
                <option value="10.5">IVA 10.5%</option>
                <option value="21">IVA 21%</option>
              </select>
              <p className="text-xs text-gray-500 mt-1">
                {!formData.net_amount || parseFloat(formData.net_amount) === 0 
                  ? 'Ingresá el monto neto para activar' 
                  : ivaPct === 0 && iva !== 0
                    ? `La fila trae $${iva.toLocaleString('es-AR', { minimumFractionDigits: 2 })} de IVA, sin un porcentaje único`
                    : 'Se calcula automáticamente (incluye montos negativos)'}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                IVA 21% <span className="text-gray-500">(calculado)</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={ivaPct === 21 ? iva.toFixed(2) : ''}
                readOnly
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                IVA 10.5% <span className="text-gray-500">(calculado)</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={ivaPct === 10.5 ? iva.toFixed(2) : ''}
                readOnly
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 cursor-not-allowed"
              />
            </div>
          </div>

          {/* Otros conceptos */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Descuento (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={formData.discount || ''}
                onChange={(e) => handleInputChange('discount', e.target.value)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                placeholder="Ej: 5 = 5%"
              />
              <p className="text-xs text-gray-500 mt-1">
                Se aplica como porcentaje del subtotal
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Otros Cargos
                <span className="text-xs text-gray-500 dark:text-gray-400 ml-1">
                  (+ cargos, - descuentos)
                </span>
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.other_charges || ''}
                onChange={(e) => handleInputChange('other_charges', e.target.value)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                placeholder="0.00 (ej: -50 para descuento)"
              />
            </div>
          </div>

          {/* Control de Ingresos Brutos */}
          <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-700">
            <div className="flex items-center space-x-3">
              <input
                type="checkbox"
                id="apply_gross_income"
                checked={formData.apply_gross_income || false}
                onChange={(e) => handleInputChange('apply_gross_income', e.target.checked)}
                className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 dark:focus:ring-blue-600 dark:ring-offset-gray-800 focus:ring-2 dark:bg-gray-700 dark:border-gray-600"
              />
              <label htmlFor="apply_gross_income" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Aplicar Retención de Ingresos Brutos (4%)
              </label>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 ml-7">
              Se aplica sobre el monto neto cuando está habilitado
            </p>
          </div>

          {/* Cálculos automáticos */}
          <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Cálculos Automáticos</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-600 dark:text-gray-400">Subtotal (sin IB):</span>
                <span className="ml-2 font-semibold text-gray-900 dark:text-white">
                  ${(subtotal - grossIncome).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-gray-600 dark:text-gray-400">
                  Ingresos Brutos (4%):
                  {!formData.apply_gross_income && <span className="text-red-500 ml-1">[Deshabilitado]</span>}
                </span>
                <span className="ml-2 font-semibold text-gray-900 dark:text-white">
                  ${grossIncome.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-gray-600 dark:text-gray-400">Total antes descuento:</span>
                <span className="ml-2 font-semibold text-blue-600 dark:text-blue-400">
                  ${subtotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-gray-600 dark:text-gray-400">Descuento ({formData.discount || 0}%):</span>
                <span className="ml-2 font-semibold text-red-600 dark:text-red-400">
                  -${discountAmount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-300 dark:border-gray-600">
              <div className="flex justify-between items-center">
                <span className="text-gray-700 dark:text-gray-300 font-medium">Total Final:</span>
                <span className="font-bold text-xl text-green-600 dark:text-green-400">
                  ${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          {/* Notas */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Notas
            </label>
            <input
              type="text"
              value={formData.notes || ''}
              onChange={(e) => handleInputChange('notes', e.target.value)}
              className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            />
          </div>
        </div>

        {/* Botones de acción */}
        <div className="flex justify-between items-center pt-6 mt-6 border-t border-gray-200 dark:border-gray-700">
          <div className="flex space-x-2">
            <Button
              onClick={handleSkip}
              className="bg-gray-500 hover:bg-gray-600"
            >
              ⏭️ Saltar Esta
            </Button>
            
            {isNonCorrectableError(currentError) && (
              <Button
                onClick={handleSkipNonCorrectableErrors}
                className="bg-orange-500 hover:bg-orange-600"
                title="Saltar errores que no se pueden corregir automáticamente"
              >
                🚫 Saltar No Corregibles
              </Button>
            )}
            
            <Button
              onClick={onClose}
              className="bg-red-500 hover:bg-red-600"
            >
              ❌ Cancelar Todo
            </Button>
          </div>
          
          <div className="flex space-x-2">
            {/* Mostrar botón de procesamiento en lote solo si hay errores autocorregibles */}
            {(() => {
              const remainingAutoCorrectableCount = errors.slice(currentErrorIndex).filter(canAutoCorrect).length;
              return remainingAutoCorrectableCount > 1 && (
                <Button
                  onClick={handleBatchAutoCorrect}
                  disabled={loading || batchProgress.processing}
                  className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400"
                  title={`Procesar automáticamente ${remainingAutoCorrectableCount} errores corregibles`}
                >
                  {batchProgress.processing ? 
                    `� Procesando... (${batchProgress.current}/${batchProgress.total})` :
                    `�🚀 Auto-Corregir Lote (${remainingAutoCorrectableCount})`
                  }
                </Button>
              );
            })()}
            
            <Button
              onClick={handleSaveAndNext}
              disabled={loading || batchProgress.processing}
              className="bg-green-600 hover:bg-green-700 disabled:bg-green-400"
            >
              {loading || batchProgress.processing ? 'Procesando...' : 
                currentErrorIndex < errors.length - 1 ? 
                  '✅ Guardar y Siguiente' : 
                  '🎉 Guardar y Finalizar'
              }
            </Button>
          </div>
        </div>
      </div>

      {/* Modal de comparación de duplicados */}
      {showDuplicateComparison && currentDuplicateInfo && (
        <DuplicateComparisonModal
          duplicateInfo={currentDuplicateInfo}
          onClose={() => {
            setShowDuplicateComparison(false);
            setCurrentDuplicateInfo(null);
          }}
          onUpdate={handleUpdateDuplicate}
          onSkip={handleSkipDuplicate}
        />
      )}
    </div>
  );
};

export default ErrorCorrectionWizard;
