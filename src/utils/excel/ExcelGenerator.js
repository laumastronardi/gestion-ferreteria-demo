// src/utils/excel/ExcelGenerator.js
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { ExcelStyles, ColumnConfig, RowHeights } from './ExcelStyles';
import { ExcelDataProcessor } from './ExcelDataProcessor';
import { ExcelFormatter } from './ExcelFormatter';

/**
 * Generador principal de archivos Excel para recibos de sueldo
 */
export class ExcelGenerator {
  constructor(summaryData, employeeName) {
    this.summaryData = summaryData;
    this.employeeName = employeeName;
    this.dataProcessor = new ExcelDataProcessor(summaryData);
    this.workbook = new ExcelJS.Workbook();
    this.worksheet = this.workbook.addWorksheet('Recibo de Sueldo');
    this.formatter = new ExcelFormatter(this.worksheet);
    this.currentRow = 1;
  }

  /**
   * Configura la estructura básica del worksheet
   */
  setupWorksheet() {
    // Configurar anchos de columnas
    this.worksheet.columns = ColumnConfig;
  }

  /**
   * Crea el título principal del recibo
   */
  createTitle() {
    this.formatter.mergeCellsAndStyle(
      'A1:G1',
      'RECIBO DE SUELDO',
      ExcelStyles.titleStyle
    );
    this.formatter.setRowHeight(1, RowHeights.title);
  }

  /**
   * Crea la información del empleado
   */
  createEmployeeInfo() {
    const { employeeName, period } = this.dataProcessor.getEmployeeInfo(this.employeeName);
    this.formatter.createEmployeeHeader(
      employeeName,
      period,
      ExcelStyles.headerStyle,
      ExcelStyles.dataHeaderStyle
    );
  }

  /**
   * Crea los encabezados de la tabla principal
   */
  createTableHeaders() {
    this.currentRow = 4;
    this.formatter.createTableHeaders(
      this.currentRow,
      ExcelStyles.tableHeaderStyle,
      RowHeights.tableHeader
    );
    this.currentRow++;
  }

  /**
   * Crea las filas de conceptos salariales
   */
  createSalaryConcepts() {
    const concepts = this.dataProcessor.generateSalaryConcepts();
    
    concepts.forEach((conceptData) => {
      this.formatter.processDataRow(this.currentRow, conceptData, {
        conceptStyle: ExcelStyles.conceptDataStyle,
        emptyStyle: ExcelStyles.emptyStyle,
        amountStyle: ExcelStyles.amountStyle
      });
      this.currentRow++;
    });
  }

  /**
   * Crea las filas de descuentos y gastos extras
   */
  createDiscountsSection() {
    const discounts = this.dataProcessor.generateDiscounts();
    
    discounts.forEach((discountData) => {
      this.formatter.processDataRow(this.currentRow, discountData, {
        conceptStyle: ExcelStyles.discountStyle,
        emptyStyle: ExcelStyles.discountStyle,
        amountStyle: ExcelStyles.discountAmountStyle
      });
      this.currentRow++;
    });
  }

  /**
   * Crea la sección de subtotales
   */
  createSubtotals() {
    const { totalRemuneracion, totalDescuentos } = this.dataProcessor.calculateTotals();
    
    this.formatter.createSubtotals(
      this.currentRow,
      totalRemuneracion,
      totalDescuentos,
      ExcelStyles.subtotalStyle
    );
    this.currentRow += 2;
  }

  /**
   * Crea la sección del sueldo a cobrar
   */
  createSalaryTotal() {
    const { sueldoNetoReal } = this.dataProcessor.calculateTotals();
    
    this.formatter.createSalaryTotal(
      this.currentRow,
      sueldoNetoReal,
      ExcelStyles.salaryTotalStyle,
      RowHeights.salaryTotal
    );
    this.currentRow += 2;
  }

  /**
   * Crea la sección de comentarios si existe
   */
  createCommentsSection() {
    const comments = this.dataProcessor.getComments();
    
    if (comments) {
      this.currentRow += 2;
      this.currentRow = this.formatter.createCommentsSection(
        this.currentRow,
        comments,
        ExcelStyles.commentsHeaderStyle,
        ExcelStyles.commentsContentStyle,
        RowHeights.comments
      );
    }
  }
  /**
   * Genera y descarga el archivo Excel
   */
  async downloadExcel() {
    const buffer = await this.workbook.xlsx.writeBuffer();
    const fileName = ExcelFormatter.generateFileName(
      this.employeeName,
      this.summaryData.month,
      this.summaryData.year
    );
    
    const blob = new Blob([buffer], { 
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
    });
    
    saveAs(blob, fileName);
  }

  /**
   * Arma la hoja completa, sin descargarla. Está separado de la descarga para poder testear el contenido.
   */
  build() {
    // Configurar worksheet
    this.setupWorksheet();

    // Crear secciones del Excel
    this.createTitle();
    this.createEmployeeInfo();
    this.createTableHeaders();
    this.createSalaryConcepts();
    this.createDiscountsSection();
    this.createSubtotals();
    this.createSalaryTotal();
    this.createCommentsSection();
  }

  /**
   * Método principal que ejecuta todo el proceso de generación
   */
  async generate() {
    try {
      this.build();

      // Descargar archivo
      await this.downloadExcel();
      
    } catch (error) {
      console.error('Error al generar Excel:', error);
      throw error;
    }
  }
}

/**
 * Función pública para generar Excel (mantiene compatibilidad)
 */
export async function generateExcel(summaryData, employeeName) {
  const generator = new ExcelGenerator(summaryData, employeeName);
  await generator.generate();
}
