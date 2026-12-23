import React, { useState, useEffect } from 'react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Layout';
import * as XLSX from 'xlsx';
import { convertUTCToLocal, formatDateToISO, parseExcelDate } from '../../utils/dateTime';

// Qué dato trae cada columna, por posición (A, B, C...).
const COLUMNS = [
  'plazo', // Columna A - Plazo
  'fecha', // Columna B - Fecha
  'proveedor', // Columna C - Proveedor
  'nro_factura', // Columna D - Nro Factura
  'monto_factura', // Columna E - Monto neto
  'iva_percentage', // Columna F - % IVA
  'monto_iv', // Columna G - Monto IVA
  'boolean_ing_br', // Columna H - Aplica IIBB (1 = sí)
  'monto_ing_br', // Columna I - Monto IIBB
  'dcto', // Columna J - Descuento %
  'otros', // Columna K - Otros cargos
  'monto_total', // Columna L - Total
  'vencimiento', // Columna M - Vencimiento
  'monto_a_pagar', // Columna N - A pagar
  'payment_status', // Columna O - Estado de pago
  'payment_date', // Columna P - Fecha de pago
];

const ExcelImporter = ({ onImport, onClose, loading, progress }) => {
  const [file, setFile] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [dragActive, setDragActive] = useState(false);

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

  // Función para generar número de factura desde fecha
  const generarNumeroFacturaDesdeFecha = (fecha) => {
    try {
      let fechaBase = null;
      
      // Si es string en formato dd-mm-yyyy o dd/mm/yyyy
      if (typeof fecha === 'string') {
        const fechaLimpia = fecha.trim();
        
        // Intentar parsear dd-mm-yyyy o dd/mm/yyyy
        const partes = fechaLimpia.split(/[-\/]/);
        if (partes.length === 3) {
          const dia = partes[0].padStart(2, '0');
          const mes = partes[1].padStart(2, '0');
          const año = partes[2];
          
          // Convertir año a 2 dígitos
          const añoCorto = año.length === 4 ? año.slice(-2) : año.padStart(2, '0');
          
          fechaBase = `${dia}${mes}${añoCorto}`;
        }
      }
      
      // Si es objeto Date - usar UTC para evitar problemas de zona horaria
      if (fecha instanceof Date) {
        const dia = fecha.getUTCDate().toString().padStart(2, '0');
        const mes = (fecha.getUTCMonth() + 1).toString().padStart(2, '0');
        const año = fecha.getUTCFullYear().toString().slice(-2);
        fechaBase = `${dia}${mes}${año}`;
      }
      
      // Si es número (serial de Excel) - convertir usando utilidades centralizadas
      if (typeof fecha === 'number' && fecha > 40000 && fecha < 50000) {
        const jsDate = parseExcelDate(fecha);
        if (jsDate) {
          const dia = jsDate.getDate().toString().padStart(2, '0');
          const mes = (jsDate.getMonth() + 1).toString().padStart(2, '0');
          const año = jsDate.getFullYear().toString().slice(-2);
          fechaBase = `${dia}${mes}${año}`;
        }
      }
      
      if (!fechaBase) return null;
      
      // Simplemente retornar la fecha base sin manejar duplicados
      // Los duplicados se manejarán en la validación posterior
      return fechaBase;
    } catch (error) {
      return null;
    }
  };

  // Función para procesar y validar el porcentaje de IVA
  const processIvaPercentage = (value) => {
    if (!value) return null;
    
    try {
      let percentage = null;
      
      // Si es string, limpiar y convertir
      if (typeof value === 'string') {
        const cleanValue = value.trim().replace('%', '').replace(',', '.');
        percentage = parseFloat(cleanValue);
      } else if (typeof value === 'number') {
        percentage = value;
      }
      
      // Validar que sea un porcentaje de IVA válido
      if (percentage === 21 || percentage === 0.21) {
        return 21;
      } else if (percentage === 10.5 || percentage === 0.105) {
        return 10.5;
      } else if (percentage === 0) {
        return 0; // Sin IVA
      }
      
      return null; // Porcentaje no válido
    } catch (error) {
      return null;
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelect(e.target.files[0]);
    }
  };

  const handleFileSelect = (selectedFile) => {
    setFile(selectedFile);
    
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        
        // Buscar la hoja "Facturas recibidas" (con variaciones)
        let targetSheetName = null;
        const possibleNames = [
          'Facturas recibidas',
          'Facturas Recibidas', 
          'FACTURAS RECIBIDAS',
          'facturas recibidas',
          'Facturas_recibidas',
          'FacturasRecibidas',
          'Factura recibida',
          'Factura Recibida',
          'Recibidas'
        ];
        
        // Buscar coincidencia exacta primero
        for (const name of possibleNames) {
          if (workbook.SheetNames.includes(name)) {
            targetSheetName = name;
            break;
          }
        }
        
        // Si no encuentra coincidencia exacta, buscar por contenido similar
        if (!targetSheetName) {
          targetSheetName = workbook.SheetNames.find(sheetName => 
            sheetName.toLowerCase().includes('factura') && 
            sheetName.toLowerCase().includes('recibida')
          );
        }
        
        // Si aún no encuentra, usar la primera hoja y avisar
        if (!targetSheetName) {
          targetSheetName = workbook.SheetNames[0];
          alert(`⚠️ No se encontró la hoja "Facturas recibidas".\nUsando la hoja: "${targetSheetName}"\n\nHojas disponibles: ${workbook.SheetNames.join(', ')}`);
        }
        
        const worksheet = workbook.Sheets[targetSheetName];
        
        // Obtener el rango de celdas para saber cuántas filas realmente hay
        const range = XLSX.utils.decode_range(worksheet['!ref']);
        const totalExcelRows = range.e.r + 1; // +1 porque las filas van de 0 a N
        
        // Convertir a JSON manteniendo las fechas como objetos Date
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
          header: 1
          // Removemos raw: false y dateNF para que las fechas se procesen correctamente
        });
        
        if (jsonData.length < 2) {
          alert('El archivo debe tener al menos una fila de datos además de los headers.');
          return;
        }

        const headers = jsonData[0];
        const rows = jsonData.slice(1);

        // Array para trackear facturas ya procesadas y evitar duplicados
        const facturasProcesadas = [];

        // Mapear columnas usando posición ordinal (más confiable)
        const mappedData = rows.map((row, index) => {
          const mappedRow = {};
          
          
          // Mapear cada columna según su posición
          COLUMNS.forEach((fieldName, colIndex) => {
            const cellValue = row[colIndex];
            
            // Solo agregar si el valor no está vacío
            if (cellValue !== undefined && cellValue !== null && cellValue !== '') {
              // Para números de factura, también verificar que no sea 0
              if (fieldName === 'nro_factura' && typeof cellValue === 'number' && cellValue === 0) {
                // No agregar números de factura que sean 0
              } else {
                mappedRow[fieldName] = cellValue;
              }
            }
            


            
            // Manejo especial para fechas de Excel
            if ((fieldName === 'fecha' || fieldName === 'vencimiento' || fieldName === 'payment_date') && typeof cellValue === 'number' && cellValue > 40000 && cellValue < 50000) {
              // Convertir fecha de Excel usando utilidades centralizadas
              const jsDate = parseExcelDate(cellValue);
              if (jsDate) {
                mappedRow[fieldName] = formatDateToISO(jsDate);
              }
            }
            
            // Manejo especial para fechas string
            if ((fieldName === 'fecha' || fieldName === 'vencimiento' || fieldName === 'payment_date') && typeof cellValue === 'string' && cellValue.trim()) {
              try {
                const fechaLimpia = cellValue.trim();
                // Intentar parsear dd-mm-yyyy o dd/mm/yyyy
                const partes = fechaLimpia.split(/[-\/]/);
                if (partes.length === 3) {
                  const [dia, mes, año] = partes;
                  // Crear fecha usando utilidades centralizadas
                  const fechaArgentina = new Date(parseInt(año), parseInt(mes) - 1, parseInt(dia));
                  mappedRow[fieldName] = formatDateToISO(fechaArgentina);
                }
              } catch (error) {
                console.warn(`⚠️ No se pudo procesar la fecha: ${cellValue}`);
              }
            }
            
            // Manejo especial para estado de pago
            if (fieldName === 'payment_status' && cellValue) {
              const statusValue = cellValue.toString().trim();
              // Mapear diferentes variaciones al estado correcto
              if (statusValue.toLowerCase().includes('pagado') || statusValue.toLowerCase() === 'pago' || statusValue.toLowerCase() === 'si') {
                mappedRow[fieldName] = 'Pagado';
              } else if (statusValue.toLowerCase().includes('preparado') || statusValue.toLowerCase().includes('prep')) {
                mappedRow[fieldName] = 'preparado';
              } else if (statusValue.toLowerCase().includes('pagar') || statusValue.toLowerCase() === 'no' || statusValue.toLowerCase() === 'pendiente') {
                mappedRow[fieldName] = 'A pagar';
              } else {
                // Si no coincide con ningún patrón conocido, usar "A pagar" por defecto
                mappedRow[fieldName] = 'A pagar';
              }
            }
          });
          
          mappedRow._originalRow = index + 2; // +2 porque empezamos en 1 y saltamos header
          


          
          // Auto-generar número de factura desde fecha si no existe
          // Función para verificar si el número de factura está realmente vacío
          const numeroFacturaVacio = () => {
            if (!mappedRow.nro_factura) return true;
            if (mappedRow.nro_factura === null || mappedRow.nro_factura === undefined) return true;
            if (typeof mappedRow.nro_factura === 'string' && mappedRow.nro_factura.trim() === '') return true;
            if (typeof mappedRow.nro_factura === 'number' && mappedRow.nro_factura === 0) return true;
            return false;
          };
          
          if (numeroFacturaVacio() && mappedRow.fecha) {
            const fechaGenerada = generarNumeroFacturaDesdeFecha(mappedRow.fecha);
            if (fechaGenerada) {
              mappedRow.nro_factura = fechaGenerada;
            }
          }
          
          // Manejo simple de duplicados
          if (mappedRow.proveedor && mappedRow.nro_factura) {
            const proveedorNormalizado = mappedRow.proveedor.toString().trim().toLowerCase();
            const numeroFactura = mappedRow.nro_factura.toString().trim();
            const montoTotal = parseFloat(mappedRow.monto_factura) || 0;
            
            // Buscar si ya existe una factura con mismo proveedor, número y fecha
            const duplicada = facturasProcesadas.find(f => 
              f.proveedor.toString().trim().toLowerCase() === proveedorNormalizado && 
              f.nro_factura.toString().trim() === numeroFactura &&
              f.fecha === mappedRow.fecha
            );
            
            if (duplicada) {
              const montoExistente = duplicada.monto_total;
              
              // Si los montos son iguales, es duplicado real - se manejará como error
              if (Math.abs(montoTotal - montoExistente) < 0.01) {
                // Permitir que pase para que se detecte como duplicado en validación posterior
                
              } else {
                // Montos diferentes - simplemente sumar 1 al número de factura
                const numeroBase = parseInt(numeroFactura) || 0;
                const numeroNuevo = numeroBase + 1;
                mappedRow.nro_factura = numeroNuevo.toString();
                
                
              }
            }
            
            // Añadir la factura al tracking
            facturasProcesadas.push({
              proveedor: mappedRow.proveedor,
              nro_factura: mappedRow.nro_factura,
              fecha: mappedRow.fecha,
              monto_total: montoTotal
            });
          }
          
          // Procesar porcentaje de IVA
          if (mappedRow.iva_percentage) {
            const processedPercentage = processIvaPercentage(mappedRow.iva_percentage);
            mappedRow.iva_percentage = processedPercentage;
          }
          
          // Determinar ingresos brutos basándose en la columna H (posición 7)
          const valorIngBrutos = row[7]; // Columna H (0-indexado)
          const debeAplicarIngBrutos = (
            valorIngBrutos === 1 ||
            valorIngBrutos === '1' ||
            valorIngBrutos === true ||
            valorIngBrutos === 'true' ||
            valorIngBrutos === 'sí' ||
            valorIngBrutos === 'si'
          );
          
          mappedRow.apply_gross_income = debeAplicarIngBrutos;
          mappedRow.gross_income_percentage = 4.0; // Porcentaje por defecto
          
          
          // Procesamiento del estado de pago y validaciones
          if (!mappedRow.payment_status) {
            // Si no hay estado de pago definido, usar "A pagar" por defecto
            mappedRow.payment_status = 'A pagar';
          }
          
          // Validar que el estado de pago sea uno de los valores permitidos
          const validStatuses = ['A pagar', 'preparado', 'Pagado'];
          if (!validStatuses.includes(mappedRow.payment_status)) {
            console.warn(`⚠️ Estado de pago inválido en fila ${index + 2}: "${mappedRow.payment_status}". Usando "A pagar".`);
            mappedRow.payment_status = 'A pagar';
          }
          
          // Si el estado es "Pagado" pero no hay fecha de pago, usar la fecha de la factura
          if (mappedRow.payment_status === 'Pagado' && !mappedRow.payment_date && mappedRow.fecha) {
            mappedRow.payment_date = mappedRow.fecha;
          }
          
          // Si el estado NO es "Pagado", limpiar la fecha de pago
          if (mappedRow.payment_status !== 'Pagado' && mappedRow.payment_date) {
            mappedRow.payment_date = null;
          }
          
          
          return mappedRow;
        }).filter((row, index) => {
          // Filtro más inteligente: debe tener al menos proveedor O número de factura
          const hasEssentialData = (
            (row.proveedor && row.proveedor.toString().trim() !== '') ||
            (row.nro_factura && row.nro_factura.toString().trim() !== '') ||
            (row.fecha && row.fecha.toString().trim() !== '')
          );
          
          return hasEssentialData;
        });

        setPreviewData({
          headers,
          mappedData: mappedData.slice(0, 10), // Mostrar las primeras 10 filas para preview
          totalRows: mappedData.length,
          totalExcelRows: totalExcelRows,
          filteredOut: rows.length - mappedData.length,
          sheetName: targetSheetName,
          availableSheets: workbook.SheetNames,
          fullData: mappedData
        });
      } catch (error) {
        alert('Error al procesar el archivo Excel. Asegúrate de que sea un archivo válido.');
      }
    };
    reader.readAsArrayBuffer(selectedFile);
  };

  const handleImport = () => {
    if (previewData && previewData.fullData) {
      onImport(previewData.fullData);
    }
  };

  const formatValue = (value) => {
    if (value === undefined || value === null || value === '') return '-';
    if (typeof value === 'number') {
      return value.toLocaleString('es-AR', { minimumFractionDigits: 2 });
    }
    return value.toString();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            Importar Facturas desde Excel
          </h2>
          <Button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          >
            ✕
          </Button>
        </div>

        {/* Instrucciones */}
        <Card className="mb-6">
          <div className="p-4">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-2">
              📋 Instrucciones de Importación
            </h3>
            <div className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
              <p><strong>📋 Hoja requerida:</strong> El sistema buscará automáticamente la hoja "Facturas recibidas"</p>
              <p>
                <a href="/ejemplo-facturas.xlsx" download className="font-semibold text-blue-600 dark:text-blue-300 underline">
                  Descargar una planilla de ejemplo
                </a>{' '}
                con las columnas en el orden que se espera.
              </p>
              <p><strong>Columnas requeridas:</strong> Fecha, Proveedor, Nro Factura y Monto neto</p>
              <p><strong>Formatos esperados:</strong></p>
              <ul className="list-disc list-inside ml-4">
                <li>Fecha: DD/MM/YYYY o YYYY-MM-DD</li>
                <li>Nro Factura: Solo números</li>
                <li>Montos: Números (con o sin decimales)</li>
                <li>Proveedor: Texto (se creará automáticamente si no existe)</li>
                <li><strong>IVA %:</strong> Porcentaje (21 o 10.5) - El monto se calcula automáticamente</li>
                <li><strong>Estado de pago (Columna O):</strong> "A pagar", "preparado", "Pagado" (por defecto: "A pagar")</li>
                <li><strong>Fecha de pago (Columna P):</strong> DD/MM/YYYY (solo si estado = "Pagado")</li>
              </ul>
              <p><strong>Nota:</strong> Los Ingresos Brutos se aplicarán según la columna H (1=Sí, 0=No)</p>
              <p><strong>IVA:</strong> Solo guarde el porcentaje (21% o 10.5%). Los montos de IVA se calcularán automáticamente sobre el monto neto.</p>
              <p><strong>Estado de pago:</strong> Si se marca como "Pagado" sin fecha específica, se usará la fecha de la factura como fecha de pago.</p>
            </div>
          </div>
        </Card>

        {/* File Upload Area */}
        {!file && (
          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              dragActive
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                : 'border-gray-300 dark:border-gray-600'
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <div className="space-y-4">
              <div className="text-4xl">📊</div>
              <div>
                <p className="text-lg font-medium text-gray-900 dark:text-white">
                  Arrastra tu archivo Excel aquí
                </p>
                <p className="text-gray-600 dark:text-gray-400">
                  o haz clic para seleccionar
                </p>
              </div>
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
                id="excel-file-input"
              />
              <label
                htmlFor="excel-file-input"
                className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer transition-colors"
              >
                Seleccionar Archivo
              </label>
            </div>
          </div>
        )}

        {/* Preview */}
        {previewData && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  📊 Vista Previa y Estadísticas
                </h3>
                <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  <span className="inline-block mr-4">
                    📄 <strong>Hoja:</strong> {previewData.sheetName}
                  </span>
                  <span className="inline-block mr-4">
                    📄 <strong>{previewData.totalExcelRows}</strong> filas totales en Excel
                  </span>
                  <span className="inline-block mr-4">
                    ✅ <strong>{previewData.totalRows}</strong> filas válidas a importar
                  </span>
                  {previewData.filteredOut > 0 && (
                    <span className="inline-block text-yellow-600">
                      ⚠️ <strong>{previewData.filteredOut}</strong> filas filtradas (vacías o incompletas)
                    </span>
                  )}
                </div>
                {previewData.availableSheets && previewData.availableSheets.length > 1 && (
                  <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    <strong>Hojas disponibles:</strong> {previewData.availableSheets.join(', ')}
                  </div>
                )}
              </div>
              <Button
                onClick={() => {
                  setFile(null);
                  setPreviewData(null);
                }}
                className="text-sm"
              >
                Cambiar Archivo
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-900">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      #Fila
                    </th>
                    {previewData.headers.map((header, index) => (
                      <th
                        key={index}
                        className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {previewData.mappedData.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {row._originalRow}
                      </td>
                      {previewData.headers.map((header, colIndex) => {
                        const mappedKey = COLUMNS[colIndex];
                        return (
                          <td
                            key={colIndex}
                            className="px-4 py-2 whitespace-nowrap text-sm text-gray-900 dark:text-white"
                          >
                            {formatValue(row[mappedKey])}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {previewData.totalRows > 5 && (
              <p className="text-center text-sm text-gray-600 dark:text-gray-400">
                ... y {previewData.totalRows - 5} filas más
              </p>
            )}

            <div className="flex justify-end space-x-2 pt-4">
              <Button
                onClick={onClose}
                className="bg-gray-500 hover:bg-gray-600"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleImport}
                disabled={loading}
                className="bg-green-600 hover:bg-green-700"
              >
                {loading ? 'Importando...' : `Importar ${previewData.totalRows} Facturas`}
              </Button>
            </div>

            {/* Barra de progreso */}
            {progress && progress.isProcessing && (
              <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h4 className="font-medium text-blue-900 dark:text-blue-100">
                      Procesando importación...
                    </h4>
                    <div className="text-sm text-blue-700 dark:text-blue-300">
                      <span>{progress.current} de {progress.total}</span>
                      {(progress.success > 0 || progress.errors > 0) && (
                        <div className="text-xs mt-1 space-x-2">
                          {progress.success > 0 && (
                            <span className="text-green-600 dark:text-green-400">
                              ✅ {progress.success} exitosas
                            </span>
                          )}
                          {progress.errors > 0 && (
                            <span className="text-red-600 dark:text-red-400">
                              ❌ {progress.errors} con errores
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Barra de progreso visual */}
                  <div className="w-full bg-blue-200 dark:bg-blue-800 rounded-full h-3">
                    <div 
                      className="bg-blue-600 dark:bg-blue-400 h-3 rounded-full transition-all duration-300"
                      style={{ 
                        width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%` 
                      }}
                    ></div>
                  </div>
                  
                  {/* Mensaje de estado */}
                  <p className="text-sm text-blue-700 dark:text-blue-300">
                    {progress.stage || 'Procesando...'}
                  </p>
                  
                  {/* Porcentaje */}
                  <p className="text-xs text-blue-600 dark:text-blue-400 text-right">
                    {progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}% completado
                  </p>

                  {/* Estadísticas detalladas */}
                  {progress.counters && (
                    <div className="mt-4 pt-4 border-t border-blue-200 dark:border-blue-700">
                      <h5 className="text-sm font-medium text-blue-900 dark:text-blue-100 mb-3">
                        Estadísticas de Procesamiento
                      </h5>
                      <div className="grid grid-cols-3 gap-3 text-xs">
                        {/* Primera fila - Contadores principales */}
                        <div className="bg-green-50 dark:bg-green-900/20 p-2 rounded border border-green-200 dark:border-green-800">
                          <div className="text-green-700 dark:text-green-300 font-medium">Exitosas</div>
                          <div className="text-green-900 dark:text-green-100 text-lg font-bold">
                            {progress.counters.success || 0}
                          </div>
                        </div>
                        
                        <div className="bg-red-50 dark:bg-red-900/20 p-2 rounded border border-red-200 dark:border-red-800">
                          <div className="text-red-700 dark:text-red-300 font-medium">Con Errores</div>
                          <div className="text-red-900 dark:text-red-100 text-lg font-bold">
                            {progress.counters.errors || 0}
                          </div>
                        </div>
                        
                        <div className="bg-yellow-50 dark:bg-yellow-900/20 p-2 rounded border border-yellow-200 dark:border-yellow-800">
                          <div className="text-yellow-700 dark:text-yellow-300 font-medium">Duplicados</div>
                          <div className="text-yellow-900 dark:text-yellow-100 text-lg font-bold">
                            {(progress.counters.duplicates_skipped || 0) + (progress.counters.duplicates_with_new_number || 0)}
                          </div>
                        </div>
                        
                        {/* Segunda fila - Detalles de duplicados */}
                        {((progress.counters.duplicates_skipped || 0) > 0 || (progress.counters.duplicates_with_new_number || 0) > 0) && (
                          <>
                            <div className="bg-orange-50 dark:bg-orange-900/20 p-2 rounded border border-orange-200 dark:border-orange-800">
                              <div className="text-orange-700 dark:text-orange-300 font-medium">Omitidos</div>
                              <div className="text-orange-900 dark:text-orange-100 text-lg font-bold">
                                {progress.counters.duplicates_skipped || 0}
                              </div>
                            </div>
                            
                            <div className="bg-blue-50 dark:bg-blue-900/20 p-2 rounded border border-blue-200 dark:border-blue-800">
                              <div className="text-blue-700 dark:text-blue-300 font-medium">Renumerados</div>
                              <div className="text-blue-900 dark:text-blue-100 text-lg font-bold">
                                {progress.counters.duplicates_with_new_number || 0}
                              </div>
                            </div>
                            
                            <div className="bg-red-50 dark:bg-red-900/20 p-2 rounded border border-red-200 dark:border-red-800">
                              <div className="text-red-700 dark:text-red-300 font-medium">Conflictos</div>
                              <div className="text-red-900 dark:text-red-100 text-lg font-bold">
                                {progress.counters.duplicate_conflicts || 0}
                              </div>
                            </div>
                          </>
                        )}
                        
                        {/* Tercera fila - Errores detallados */}
                        {((progress.counters.validation_errors || 0) > 0 || (progress.counters.supplier_creation_errors || 0) > 0) && (
                          <>
                            <div className="bg-red-50 dark:bg-red-900/20 p-2 rounded border border-red-200 dark:border-red-800">
                              <div className="text-red-700 dark:text-red-300 font-medium">Validación</div>
                              <div className="text-red-900 dark:text-red-100 text-lg font-bold">
                                {progress.counters.validation_errors || 0}
                              </div>
                            </div>
                            
                            <div className="bg-red-50 dark:bg-red-900/20 p-2 rounded border border-red-200 dark:border-red-800">
                              <div className="text-red-700 dark:text-red-300 font-medium">Proveedores</div>
                              <div className="text-red-900 dark:text-red-100 text-lg font-bold">
                                {progress.counters.supplier_creation_errors || 0}
                              </div>
                            </div>
                            
                            <div className="bg-gray-50 dark:bg-gray-900/20 p-2 rounded border border-gray-200 dark:border-gray-800">
                              <div className="text-gray-700 dark:text-gray-300 font-medium">Procesadas</div>
                              <div className="text-gray-900 dark:text-gray-100 text-lg font-bold">
                                {progress.counters.processed || 0}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ExcelImporter;
