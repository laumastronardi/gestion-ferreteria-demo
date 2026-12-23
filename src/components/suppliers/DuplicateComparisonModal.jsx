import React, { useState, useEffect } from 'react';
import { Button } from '../ui/Button';
import { formatDateDisplay } from '../../utils/dateTime';
import { computeInvoiceTotals } from '../../utils/invoiceCalculations';

const DuplicateComparisonModal = ({ duplicateInfo, onClose, onUpdate, onSkip }) => {
  const [loading, setLoading] = useState(false);
  
  // Manejar tecla Escape para cerrar el modal
  useEffect(() => {
    const handleEscapeKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscapeKey);
    return () => document.removeEventListener('keydown', handleEscapeKey);
  }, [onClose]);
  
  if (!duplicateInfo) return null;
  
  const { existing, new: newData, differences } = duplicateInfo;
  
  const formatCurrency = (amount) => {
    return `$${parseFloat(amount || 0).toLocaleString('es-AR', { 
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  };
  
  const formatDifference = (field, value) => (field === 'discount' ? `${value}%` : formatCurrency(value));

  const existingTotals = computeInvoiceTotals(existing);
  const newTotals = computeInvoiceTotals(newData);

  const handleUpdate = async () => {
    setLoading(true);
    try {
      await onUpdate(existing.id, newData);
      onClose();
    } catch (error) {
      alert(`Error actualizando factura: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
              ⚠️ Factura Duplicada Detectada
            </h2>
            <p className="text-gray-600 dark:text-gray-400">
              Proveedor: <strong>{existing.suppliers?.name}</strong> • 
              Factura: <strong>{existing.invoice_number}</strong> • 
              Fecha: <strong>{formatDateDisplay(existing.invoice_date)}</strong>
            </p>
          </div>
          <Button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          >
            ✕
          </Button>
        </div>

        {/* Mensaje explicativo */}
        <div className="mb-6 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border-l-4 border-yellow-500">
          <p className="text-yellow-800 dark:text-yellow-200">
            <strong>📋 Se encontró una factura con el mismo proveedor, número y fecha, pero con datos diferentes.</strong>
          </p>
          <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
            Puedes actualizar la factura existente con los nuevos datos o mantener la actual.
          </p>
        </div>

        {/* Comparación de datos */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Datos existentes */}
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-blue-800 dark:text-blue-200 mb-4">
              📄 Datos en el Sistema
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Monto neto:</span>
                <span className="font-semibold">{formatCurrency(existing.net_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">IVA:</span>
                <span className="font-semibold">{formatCurrency(existingTotals.iva)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Ingresos Brutos:</span>
                <span className="font-semibold">{formatCurrency(existingTotals.grossIncome)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Descuento:</span>
                <span className="font-semibold">{existingTotals.discountPct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Otros Cargos:</span>
                <span className="font-semibold">{formatCurrency(existing.other_charges)}</span>
              </div>
              <hr className="my-2 border-blue-200 dark:border-blue-700" />
              <div className="flex justify-between text-base">
                <span className="text-blue-800 dark:text-blue-200 font-semibold">Total:</span>
                <span className="font-bold text-lg">{formatCurrency(existingTotals.total)}</span>
              </div>
            </div>
          </div>

          {/* Datos nuevos */}
          <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-green-800 dark:text-green-200 mb-4">
              📊 Datos del Excel
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Monto neto:</span>
                <span className="font-semibold">{formatCurrency(newData.net_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">IVA:</span>
                <span className="font-semibold">{formatCurrency(newTotals.iva)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Ingresos Brutos:</span>
                <span className="font-semibold">{formatCurrency(newTotals.grossIncome)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Descuento:</span>
                <span className="font-semibold">{newTotals.discountPct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Otros Cargos:</span>
                <span className="font-semibold">{formatCurrency(newData.other_charges)}</span>
              </div>
              <hr className="my-2 border-green-200 dark:border-green-700" />
              <div className="flex justify-between text-base">
                <span className="text-green-800 dark:text-green-200 font-semibold">Total:</span>
                <span className="font-bold text-lg">{formatCurrency(newTotals.total)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Diferencias destacadas */}
        {differences.length > 0 && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border-l-4 border-red-500">
            <h3 className="text-lg font-semibold text-red-800 dark:text-red-200 mb-3">
              🔍 Diferencias Encontradas:
            </h3>
            <div className="space-y-2">
              {differences.map((diff, index) => (
                <div key={index} className="flex justify-between items-center text-sm">
                  <span className="text-red-700 dark:text-red-300 font-medium">
                    {diff.label}:
                  </span>
                  <div className="flex space-x-4">
                    <span className="bg-blue-100 dark:bg-blue-800 px-2 py-1 rounded">
                      Sistema: {formatDifference(diff.field, diff.existing)}
                    </span>
                    <span className="text-red-600 dark:text-red-400">→</span>
                    <span className="bg-green-100 dark:bg-green-800 px-2 py-1 rounded">
                      Excel: {formatDifference(diff.field, diff.new)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Botones de acción */}
        <div className="flex justify-between items-center pt-4 border-t border-gray-200 dark:border-gray-700">
          <div className="text-sm text-gray-600 dark:text-gray-400">
            <strong>¿Qué quieres hacer?</strong>
          </div>
          
          <div className="flex space-x-3">
            <Button
              onClick={onSkip}
              className="bg-gray-500 hover:bg-gray-600 text-white"
            >
              ⏭️ Mantener Sistema y Continuar
            </Button>
            <Button
              onClick={handleUpdate}
              disabled={loading}
              className="bg-orange-600 hover:bg-orange-700 text-white"
            >
              {loading ? 'Actualizando...' : '📝 Actualizar con Datos del Excel'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DuplicateComparisonModal;
