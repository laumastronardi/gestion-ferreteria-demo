import React from 'react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Layout';

const ImportResults = ({ results, onClose, onCorrectErrors }) => {
  if (!results) return null;

  const { success, errors, created_suppliers, import_batch_id } = results;
  const totalProcessed = success.length + errors.length;
  const successRate = totalProcessed > 0 ? ((success.length / totalProcessed) * 100).toFixed(1) : 0;

  return (
    <Card>
      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            📊 Resultados de Importación
          </h3>
          <Button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          >
            ✕
          </Button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="text-center p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
            <div className="text-2xl font-bold text-green-600">{success.length}</div>
            <div className="text-sm text-green-700 dark:text-green-400">Facturas Creadas</div>
          </div>
          
          <div className="text-center p-4 bg-red-50 dark:bg-red-900/20 rounded-lg">
            <div className="text-2xl font-bold text-red-600">{errors.length}</div>
            <div className="text-sm text-red-700 dark:text-red-400">Errores</div>
          </div>
          
          <div className="text-center p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
            <div className="text-2xl font-bold text-blue-600">{created_suppliers.length}</div>
            <div className="text-sm text-blue-700 dark:text-blue-400">Proveedores Nuevos</div>
          </div>
          
          <div className="text-center p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
            <div className="text-2xl font-bold text-purple-600">{successRate}%</div>
            <div className="text-sm text-purple-700 dark:text-purple-400">Tasa de Éxito</div>
          </div>
        </div>

        {/* Batch ID */}
        {import_batch_id && (
          <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
            <div className="text-sm text-gray-600 dark:text-gray-400">
              <strong>ID de Lote:</strong> {import_batch_id}
            </div>
          </div>
        )}

        {/* New Suppliers */}
        {created_suppliers.length > 0 && (
          <div className="mb-6">
            <h4 className="font-semibold text-gray-900 dark:text-white mb-2">
              ✨ Proveedores Creados Automáticamente
            </h4>
            <div className="flex flex-wrap gap-2">
              {created_suppliers.map(supplier => (
                <span
                  key={supplier.id}
                  className="px-3 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 rounded-full text-sm"
                >
                  {supplier.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Success Details */}
        {success.length > 0 && (
          <div className="mb-6">
            <h4 className="font-semibold text-green-700 dark:text-green-400 mb-2">
              ✅ Facturas Procesadas Exitosamente ({success.length})
            </h4>
            <div className="max-h-40 overflow-y-auto space-y-1">
              {success.slice(0, 10).map((item, index) => (
                <div
                  key={index}
                  className="text-sm text-gray-600 dark:text-gray-400 p-2 bg-green-50 dark:bg-green-900/20 rounded"
                >
                  <strong>Fila {item.row}:</strong> {item.data.suppliers?.name} - 
                  Factura #{item.data.invoice_number} - 
                  ${item.data.total_amount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </div>
              ))}
              {success.length > 10 && (
                <div className="text-sm text-gray-500 dark:text-gray-500 text-center">
                  ... y {success.length - 10} más
                </div>
              )}
            </div>
          </div>
        )}

        {/* Error Details */}
        {errors.length > 0 && (
          <div>
            <h4 className="font-semibold text-red-700 dark:text-red-400 mb-2">
              ❌ Errores Encontrados ({errors.length})
            </h4>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {errors.map((error, index) => (
                <div
                  key={index}
                  className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border-l-4 border-red-500"
                >
                  <div className="font-medium text-red-800 dark:text-red-200">
                    Fila {error.row}
                  </div>
                  <div className="text-sm text-red-700 dark:text-red-300 mt-1">
                    {error.errors.map((err, errIndex) => (
                      <div key={errIndex}>• {err}</div>
                    ))}
                  </div>
                  {error.data && Object.keys(error.data).length > 0 && (
                    <div className="text-xs text-red-600 dark:text-red-400 mt-2 font-mono">
                      Datos: {JSON.stringify(error.data, null, 2)}
                    </div>
                  )}
                </div>
              ))}
            </div>
            
            <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
              <div className="text-sm text-yellow-800 dark:text-yellow-200">
                💡 <strong>Para corregir errores:</strong>
                <ul className="list-disc list-inside mt-2">
                  <li>Revisa que las fechas estén en formato DD/MM/YYYY</li>
                  <li>Verifica que los números de factura solo contengan dígitos</li>
                  <li>Asegúrate de que haya al menos un monto mayor a 0</li>
                  <li>Completa los campos requeridos: Fecha, Proveedor, Nro Factura</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Summary Message */}
        <div className="mt-6 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
          <div className="flex justify-between items-center">
            <div className="text-gray-700 dark:text-gray-300">
              {success.length > 0 && errors.length === 0 && (
                <span className="text-green-600 font-semibold">
                  🎉 ¡Todas las facturas se importaron exitosamente!
                </span>
              )}
              {success.length > 0 && errors.length > 0 && (
                <span>
                  ✅ {success.length} facturas importadas correctamente. 
                  ⚠️ {errors.length} requieren revisión.
                </span>
              )}
              {success.length === 0 && errors.length > 0 && (
                <span className="text-red-600 font-semibold">
                  ❌ No se pudo importar ninguna factura. Revisa los errores arriba.
                </span>
              )}
            </div>
            
            <div className="flex space-x-2">
              {errors.length > 0 && onCorrectErrors && (
                <Button
                  onClick={onCorrectErrors}
                  className="bg-orange-600 hover:bg-orange-700 text-white"
                >
                  🔧 Corregir Errores
                </Button>
              )}
              <Button
                onClick={onClose}
                className="bg-gray-600 hover:bg-gray-700 text-white"
              >
                Cerrar
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default ImportResults;
