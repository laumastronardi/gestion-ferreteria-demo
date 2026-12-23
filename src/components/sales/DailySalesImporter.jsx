import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  XMarkIcon,
  TableCellsIcon,
  LightBulbIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  MinusCircleIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { FormField } from '../ui/FormFields';
import { CARD_TYPE_LABELS } from '../../services/dailySalesApi';
import { formatDateToISO, formatDateDisplay, normalizeDateToISO } from '../../utils/dateTime';
import { formatSalesAmount } from './salesFormatting';

export default function DailySalesImporter({ onImport, onClose, paymentMethods }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [importResult, setImportResult] = useState(null);

  // Mapeo de columnas fijas de la planilla
  const COLUMN_MAPPING = {
    A: 'date',           // Fecha
    B: 'efectivo',       // Monto Efectivo
    D: 'visa_debito',    // Monto Visa débito
    E: 'visa_credito',   // Monto Visa crédito
    H: 'mc_debito',      // Monto Mastercard débito
    I: 'mc_credito',     // Monto Mastercard crédito
    M: 'mp_qr',          // Monto MercadoPago QR
    N: 'mp_transferencia' // Monto MercadoPago Transferencias
  };

  // Mapeo a nuestros métodos de pago internos
  const PAYMENT_METHOD_MAPPING = {
    'efectivo': 'efectivo',
    'visa_debito': 'debito',
    'visa_credito': 'credito',
    'mc_debito': 'debito',
    'mc_credito': 'credito',
    'mp_qr': 'qr_digital',
    'mp_transferencia': 'transferencia'
  };

  // Mapeo a tipos de tarjeta
  const CARD_TYPE_MAPPING = {
    'efectivo': null,    // Efectivo no tiene tipo de tarjeta
    'visa_debito': 'visa',
    'visa_credito': 'visa',
    'mc_debito': 'mastercard',
    'mc_credito': 'mastercard',
    // El QR se registra como 'billetera': no se puede saber qué billetera se usó,
    // igual que en lo que trae Clover. La transferencia sí es de MercadoPago.
    'mp_qr': 'billetera',
    'mp_transferencia': 'mercadopago'
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      if (!selectedFile.name.match(/\.(xlsx|xls)$/)) {
        setError('Por favor selecciona un archivo Excel (.xlsx o .xls)');
        return;
      }
      setFile(selectedFile);
      setError('');
      setImportResult(null);
      processFile(selectedFile);
    }
  };

  const processFile = async (file) => {
    try {
      setLoading(true);
      const { worksheet, sheetName } = await readExcelFile(file);
      const parsedData = parseExcelData(worksheet, sheetName);
      setPreview(parsedData);
    } catch (err) {
      setError(`Error al procesar el archivo: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const readExcelFile = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });

          // Buscar específicamente la hoja "Resumen Venta"
          let sheetName = 'Resumen Venta';
          if (!workbook.Sheets[sheetName]) {
            // Si no existe, buscar nombres similares
            const similarNames = workbook.SheetNames.filter(name =>
              name.toLowerCase().includes('resumen') ||
              name.toLowerCase().includes('venta')
            );

            if (similarNames.length > 0) {
              sheetName = similarNames[0];
            } else {
              // Como último recurso, usar la primera hoja
              sheetName = workbook.SheetNames[0];
            }
          }

          const worksheet = workbook.Sheets[sheetName];
          if (!worksheet) {
            reject(new Error(`No se pudo encontrar la hoja "${sheetName}" en el archivo Excel`));
            return;
          }

          resolve({ worksheet, sheetName });
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error('Error al leer el archivo'));
      reader.readAsArrayBuffer(file);
    });
  };

  const parseExcelData = (worksheet, sheetName) => {
    const sales = [];
    const range = XLSX.utils.decode_range(worksheet['!ref']);




    // Empezar desde la fila 2 (asumiendo que la fila 1 son headers)
    for (let row = range.s.r + 1; row <= range.e.r; row++) {
      const dateCell = worksheet[XLSX.utils.encode_cell({ r: row, c: 0 })]; // Columna A

      if (!dateCell || !dateCell.v) continue; // Saltar filas sin fecha

      const date = parseExcelDate(dateCell.v);
      if (!date) continue;

      // Procesar cada columna de montos
      Object.entries(COLUMN_MAPPING).forEach(([col, field]) => {
        if (field === 'date') return; // Ya procesamos la fecha

        const colIndex = col.charCodeAt(0) - 'A'.charCodeAt(0);
        const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: colIndex })];

        if (cell && cell.v && parseFloat(cell.v) > 0) {
          const amount = parseFloat(cell.v);
          const paymentMethod = PAYMENT_METHOD_MAPPING[field];
          const cardType = CARD_TYPE_MAPPING[field];

          sales.push({
            date: date,
            amount: amount,
            payment_method: paymentMethod,
            card_type: cardType,
            source_column: col,
            source_field: field
          });
        }
      });
    }

    return sales;
  };

  const parseExcelDate = (value) => {
    // Usar la función genérica para normalizar fechas y evitar problemas de localización
    const normalizedDate = normalizeDateToISO(value);
    if (normalizedDate) {
      return normalizedDate;
    }

    // Fallback para casos específicos de Excel
    if (typeof value === 'number') {
      try {
        const date = XLSX.SSF.parse_date_code(value);
        return `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`;
      } catch (error) {
        console.warn('Error parseando fecha de Excel:', error);
        return null;
      }
    }

    return null;
  };

  const handleImport = async () => {
    if (!preview || preview.length === 0) {
      setError('No hay datos para importar');
      return;
    }

    setLoading(true);
    setError('');
    setImportResult(null);
    try {
      const result = await onImport(preview);
      if (result.success) {
        setImportResult(result.summary || {
          total: preview.length,
          imported: preview.length,
          skipped: 0,
          errors: 0
        });
      } else {
        setError(result.error || 'Error al importar los datos');
      }
    } catch (err) {
      setError('Error inesperado durante la importación');
    } finally {
      setLoading(false);
    }
  };

  const getPaymentMethodStats = () => {
    if (!preview) return {};

    const stats = {};
    preview.forEach(sale => {
      const method = sale.payment_method;
      if (!stats[method]) {
        stats[method] = { count: 0, total: 0 };
      }
      stats[method].count++;
      stats[method].total += sale.amount;
    });

    return stats;
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-gray-800 rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-700 flex-shrink-0">
          <h2 className="text-xl font-semibold text-white">
            Importar Ventas desde Excel
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-300"
            disabled={loading}
            aria-label="Cerrar"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Content - scrollable */}
        <div className="p-6 overflow-y-auto flex-1 min-h-0">
          {/* Instrucciones */}
          <div className="mb-6 p-4 bg-blue-900 rounded-lg">
            <h3 className="font-semibold text-blue-200 mb-2">
              Formato del archivo Excel
            </h3>
            <div className="text-sm text-blue-300 space-y-1">
              <p className="flex items-center gap-1.5"><TableCellsIcon className="w-4 h-4 flex-shrink-0" /> <strong>Hoja requerida:</strong> "Resumen Venta"</p>
              <p>
                <a href="/ejemplo-ventas.xlsx" download className="font-semibold underline">Descargar una planilla de ejemplo</a>
              </p>
              <p><strong>Columna A:</strong> Fecha</p>
              <p><strong>Columna B:</strong> Monto Efectivo</p>
              <p><strong>Columna D:</strong> Monto Visa Débito</p>
              <p><strong>Columna E:</strong> Monto Visa Crédito</p>
              <p><strong>Columna H:</strong> Monto Mastercard Débito</p>
              <p><strong>Columna I:</strong> Monto Mastercard Crédito</p>
              <p><strong>Columna M:</strong> Monto MercadoPago QR</p>
              <p><strong>Columna N:</strong> Monto MercadoPago Transferencias</p>
              <p className="flex items-center gap-1.5 text-xs italic mt-2">
                <LightBulbIcon className="w-3.5 h-3.5 flex-shrink-0" />
                El sistema buscará automáticamente la hoja "Resumen Venta" o una similar.
              </p>
            </div>
          </div>

          <ErrorMessage message={error} className="mb-4" />

          {/* Resultado de la importación */}
          {importResult && (
            <div role="status" className="mb-6 p-4 bg-green-900/20 border border-green-800 rounded-lg">
              <div className="flex items-center gap-2 text-green-300 font-semibold mb-3">
                <CheckCircleIcon className="w-5 h-5" />
                Importación completada
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div className="flex items-center gap-2 text-gray-300">
                  <DocumentTextIcon className="w-4 h-4" />
                  {importResult.total} procesados
                </div>
                <div className="flex items-center gap-2 text-green-300">
                  <CheckCircleIcon className="w-4 h-4" />
                  {importResult.imported} importados
                </div>
                {importResult.skipped > 0 && (
                  <div className="flex items-center gap-2 text-yellow-300">
                    <MinusCircleIcon className="w-4 h-4" />
                    {importResult.skipped} salteados (duplicados)
                  </div>
                )}
                {importResult.errors > 0 && (
                  <div className="flex items-center gap-2 text-red-300">
                    <ExclamationTriangleIcon className="w-4 h-4" />
                    {importResult.errors} errores
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Selector de archivo */}
          <div className="mb-6">
            <FormField
              label="Seleccionar archivo Excel"
              id="sales-excel-file"
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              disabled={loading}
            />
          </div>

          {/* Loading */}
          {loading && (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          )}

          {/* Preview */}
          {preview && preview.length > 0 && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-semibold text-white">
                  Vista Previa
                </h3>
                <span className="text-sm text-gray-400">
                  {preview.length} transacciones encontradas
                </span>
              </div>

              {/* Estadísticas por método de pago */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                {Object.entries(getPaymentMethodStats()).map(([method, stats]) => (
                  <div key={method} className="p-2 bg-gray-700 rounded-lg">
                    <div className="text-xs font-medium text-gray-300">
                      {paymentMethods[method] || method}
                    </div>
                    <div className="text-sm font-semibold text-blue-400">
                      {formatSalesAmount(stats.total)}
                    </div>
                    <div className="text-xs text-gray-400">
                      {stats.count} transacciones
                    </div>
                  </div>
                ))}
              </div>

              {/* Tabla de preview */}
              <div className="overflow-x-auto max-h-64 border border-gray-700 rounded-lg">
                <table className="min-w-full divide-y divide-gray-700">
                  <thead className="bg-gray-800 sticky top-0">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-300 uppercase">
                        Fecha
                      </th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-300 uppercase">
                        Monto
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-300 uppercase">
                        Método de Pago
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-300 uppercase">
                        Tipo de Tarjeta
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-300 uppercase">
                        Origen
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-gray-900 divide-y divide-gray-700">
                    {preview.slice(0, 20).map((sale, index) => (
                      <tr key={index} className="hover:bg-gray-800">
                        <td className="px-4 py-2 text-sm text-white">
                          {formatDateDisplay(sale.date)}
                        </td>
                        <td className="px-4 py-2 text-sm text-right text-white">
                          {formatSalesAmount(sale.amount)}
                        </td>
                        <td className="px-4 py-2 text-sm text-white">
                          {paymentMethods[sale.payment_method] || sale.payment_method}
                        </td>
                        <td className="px-4 py-2 text-sm text-white">
                          {sale.card_type ? (
                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-900 text-blue-200">
                              {CARD_TYPE_LABELS[sale.card_type] || sale.card_type}
                            </span>
                          ) : (
                            <span className="text-gray-500">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-400">
                          Columna {sale.source_column}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.length > 20 && (
                  <div className="p-3 text-center text-sm text-gray-400 bg-gray-800">
                    ... y {preview.length - 20} transacciones más
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Botones - fixed at bottom */}
        <div className="flex justify-end gap-3 p-6 border-t border-gray-700 flex-shrink-0 bg-gray-800">
          <Button
            onClick={onClose}
            variant="outline"
            disabled={loading}
          >
            {importResult ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!importResult && (
            <Button
              onClick={handleImport}
              disabled={loading || !preview || preview.length === 0}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Importando...
                </div>
              ) : (
                `Importar ${preview ? preview.length : 0} transacciones`
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
