import { calculateInvoiceTotal } from './invoiceCalculations';
import { importOrExplain } from './lazyWithReload';

/**
 * Carga el template del banco desde la carpeta public
 * @returns {Promise<ArrayBuffer>} - Buffer del archivo template
 */
const loadBankTemplate = async () => {
  try {
    const response = await fetch('/plantilla-transferencias.xlsx');
    if (!response.ok) {
      throw new Error(`Error al cargar template: ${response.status}`);
    }
    return await response.arrayBuffer();
  } catch (error) {
    console.error('❌ Error cargando template del banco:', error);
    throw error;
  }
};

/**
 * Genera un archivo Excel usando el template del banco
 * @param {Array} invoices - Array de facturas seleccionadas con sus datos de proveedor
 * @returns {Promise<Blob>} - Blob del archivo Excel generado
 */
export const generateBankTransferExcel = async (invoices) => {
  try {
    // La librería de Excel pesa: se baja recién al exportar
    const XLSX = await importOrExplain(() => import('xlsx'));

    // Cargar el template del banco
    const templateBuffer = await loadBankTemplate();
    
    // Leer el template como workbook
    const workbook = XLSX.read(templateBuffer, { type: 'array' });
    const sheetNames = workbook.SheetNames;
    const worksheet = workbook.Sheets[sheetNames[0]]; // Usar la primera hoja
    
    // Preparar los datos de las facturas
    invoices.forEach((invoice, index) => {
      const supplier = invoice.suppliers;
      
      // Calcular el monto total de la factura
      const finalAmount = calculateInvoiceTotal(invoice);

      // Formatear el monto sin separadores de miles, solo con punto decimal
      const amountFormatted = finalAmount.toFixed(2);
      
      // Formatear CUIT sin guiones (eliminar cualquier guión si existe)
      const cuitOriginal = supplier?.cuit || '';
      const cuitClean = cuitOriginal.replace(/-/g, '');
      
      // Generar el texto descriptivo: "NombreProveedor Fact NXXXX"
      const description = `${supplier?.name || 'Sin nombre'} Fact N${invoice.invoice_number || 'S/N'}`;
      
      // Calcular la fila donde insertar (asumiendo que los datos empiezan en fila 2, después del header)
      const rowIndex = index + 2; // +2 porque las filas son 1-based y saltamos el header
      
      // Insertar datos en las celdas correspondientes
      // Asumiendo orden: A=CUIT, B=CBU, C=Descripcion, D=Monto, etc.
      const cellCuit = `A${rowIndex}`;
      const cellCbu = `B${rowIndex}`;
      const cellDesc = `C${rowIndex}`;
      const cellMonto = `D${rowIndex}`;
      
      // Crear las celdas con formato de texto
      worksheet[cellCuit] = { v: cuitClean, t: 's' };
      worksheet[cellCbu] = { v: supplier?.cbu || '', t: 's' };
      worksheet[cellDesc] = { v: description, t: 's' };
      worksheet[cellMonto] = { v: amountFormatted, t: 's' };
    });
    
    // Actualizar el rango de la hoja para incluir todas las filas con datos
    const lastRow = invoices.length + 1; // +1 para incluir el header
    const newRange = `A1:D${lastRow}`;
    worksheet['!ref'] = newRange;
    
    // Generar el archivo Excel
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    
    return blob;
    
  } catch (error) {
    console.error('❌ Error generando Excel con template:', error);
    throw error;
  }
};

/**
 * Descarga el archivo Excel generado
 * @param {Blob} blob - Blob del archivo Excel
 * @param {string} filename - Nombre del archivo (opcional)
 */
export const downloadExcel = (blob, filename = 'transferencias_bancarias.xlsx') => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

/**
 * Función principal para exportar facturas seleccionadas a Excel
 * @param {Array} selectedInvoices - Array de facturas seleccionadas
 */
export const exportSelectedInvoicesToBankTransfer = async (selectedInvoices) => {
  if (!selectedInvoices || selectedInvoices.length === 0) {
    console.warn('No hay facturas seleccionadas para exportar');
    return;
  }
  
  try {
    
    // Generar el archivo Excel usando el template
    const blob = await generateBankTransferExcel(selectedInvoices);
    
    // Generar nombre de archivo con fecha actual
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0]; // Formato: YYYY-MM-DD
    const filename = `transferencias_bancarias_${dateStr}.xlsx`;
    
    // Descargar el archivo
    downloadExcel(blob, filename);
    
    
  } catch (error) {
    console.error('❌ Error en exportación:', error);
    alert(error.userMessage || 'Error al generar el archivo de transferencias. Por favor, verifica que el template del banco esté disponible.');
    throw error;
  }
};
