// src/utils/excel/ExcelFormatter.js

/**
 * Utilidades para formateo y manejo del Excel
 */
export class ExcelFormatter {
  constructor(worksheet) {
    this.worksheet = worksheet;
  }

  /**
   * Aplica estilo a una celda
   */
  applyCellStyle(cellAddress, style) {
    const cell = this.worksheet.getCell(cellAddress);
    cell.style = style;
    return cell;
  }

  /**
   * Establece valor y estilo de una celda
   */
  setCellValueAndStyle(cellAddress, value, style) {
    const cell = this.worksheet.getCell(cellAddress);
    cell.value = value;
    cell.style = style;
    return cell;
  }

  /**
   * Combina celdas y aplica estilo
   */
  mergeCellsAndStyle(range, value, style) {
    this.worksheet.mergeCells(range);
    const cell = this.worksheet.getCell(range.split(':')[0]);
    cell.value = value;
    cell.style = style;
    return cell;
  }

  /**
   * Establece altura de una fila
   */
  setRowHeight(rowNumber, height) {
    this.worksheet.getRow(rowNumber).height = height;
  }

  /**
   * Procesa una fila de datos aplicando estilos
   */
  processDataRow(rowNumber, data, styles) {
    const [detail, empty1, empty2, empty3, amount, discount] = data;
    const { conceptStyle, emptyStyle, amountStyle } = styles;

    // Detalle (combinado de A a E)
    this.setCellValueAndStyle(`A${rowNumber}`, detail, conceptStyle);
    this.worksheet.mergeCells(`A${rowNumber}:E${rowNumber}`);
    
    // Monto
    this.setCellValueAndStyle(`F${rowNumber}`, amount, amountStyle);
    
    // Descuento
    this.setCellValueAndStyle(`G${rowNumber}`, discount, amountStyle);
  }

  /**
   * Crea la sección de encabezado del empleado
   */
  createEmployeeHeader(employeeName, period, headerStyle, dataHeaderStyle) {
    // Empleado
    this.setCellValueAndStyle('A2', 'Empleado:', headerStyle);
    this.worksheet.mergeCells('B2:C2');
    this.setCellValueAndStyle('B2', employeeName, dataHeaderStyle);
    
    // Período
    this.setCellValueAndStyle('D2', 'Período:', headerStyle);
    this.worksheet.mergeCells('E2:G2');
    this.setCellValueAndStyle('E2', period, dataHeaderStyle);
  }

  /**
   * Crea la sección de encabezados de tabla
   */
  createTableHeaders(currentRow, tableHeaderStyle, rowHeight) {
    this.setCellValueAndStyle(`A${currentRow}`, 'Detalle', tableHeaderStyle);
    this.worksheet.mergeCells(`A${currentRow}:E${currentRow}`);
    this.setCellValueAndStyle(`F${currentRow}`, 'Remuneración', tableHeaderStyle);
    this.setCellValueAndStyle(`G${currentRow}`, 'Descuento', tableHeaderStyle);
    this.setRowHeight(currentRow, rowHeight);
  }

  /**
   * Crea la sección de subtotales
   */
  createSubtotals(currentRow, totalRemuneracion, totalDescuentos, subtotalStyle) {
    this.setCellValueAndStyle(`A${currentRow}`, 'Sub-Totales', subtotalStyle);
    this.worksheet.mergeCells(`A${currentRow}:E${currentRow}`);
    this.setCellValueAndStyle(`F${currentRow}`, totalRemuneracion, subtotalStyle);
    this.setCellValueAndStyle(`G${currentRow}`, totalDescuentos, subtotalStyle);
  }

  /**
   * Crea la sección de sueldo a cobrar
   */
  createSalaryTotal(currentRow, sueldoNetoReal, salaryTotalStyle, rowHeight) {
    this.worksheet.mergeCells(`A${currentRow}:E${currentRow}`);
    this.setCellValueAndStyle(`A${currentRow}`, 'SUELDO A COBRAR', salaryTotalStyle);
    
    this.worksheet.mergeCells(`F${currentRow}:G${currentRow}`);
    this.setCellValueAndStyle(`F${currentRow}`, sueldoNetoReal, salaryTotalStyle);
    
    this.setRowHeight(currentRow, rowHeight);
  }

  /**
   * Crea la sección de comentarios
   */
  createCommentsSection(currentRow, comments, commentsHeaderStyle, commentsContentStyle, rowHeight) {
    // Encabezado de comentarios
    this.worksheet.mergeCells(`A${currentRow}:G${currentRow}`);
    this.setCellValueAndStyle(`A${currentRow}`, 'Comentarios:', commentsHeaderStyle);
    currentRow++;

    // Contenido de comentarios
    this.worksheet.mergeCells(`A${currentRow}:G${currentRow}`);
    this.setCellValueAndStyle(`A${currentRow}`, comments, commentsContentStyle);
    this.setRowHeight(currentRow, rowHeight);
    
    return currentRow;
  }

  /**
   * Genera el nombre del archivo
   */
  static generateFileName(employeeName, month, year) {
    return `Recibo_${employeeName.replace(/\s+/g, '_')}_${month}_${year}.xlsx`;
  }
}
