// src/utils/excel/ExcelStyles.js

// Formato de pesos para las celdas con importes. La celda guarda el número y Excel lo muestra con los
// separadores de la computadora de quien lo abre (en Argentina: $800.000,00).
const FORMATO_PESOS = '"$"#,##0.00';

/**
 * Definiciones de estilos para el Excel
 */
export const ExcelStyles = {
  // Estilo para encabezados principales
  headerStyle: {
    font: { bold: true, size: 11 },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: {
      top: { style: 'thick', color: { argb: 'FF000000' } },
      left: { style: 'thick', color: { argb: 'FF000000' } },
      bottom: { style: 'thick', color: { argb: 'FF000000' } },
      right: { style: 'thick', color: { argb: 'FF000000' } }
    },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6E6E6' } }
  },

  // Estilo para datos de encabezado
  dataHeaderStyle: {
    font: { size: 12 },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    }
  },

  // Estilo para el título principal
  titleStyle: {
    font: { bold: true, size: 16, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: {
      top: { style: 'thick', color: { argb: 'FF000000' } },
      left: { style: 'thick', color: { argb: 'FF000000' } },
      bottom: { style: 'thick', color: { argb: 'FF000000' } },
      right: { style: 'thick', color: { argb: 'FF000000' } }
    }
  },

  // Estilo para encabezados de tabla
  tableHeaderStyle: {
    font: { bold: true, size: 11 },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: {
      top: { style: 'thick', color: { argb: 'FF000000' } },
      left: { style: 'thick', color: { argb: 'FF000000' } },
      bottom: { style: 'thick', color: { argb: 'FF000000' } },
      right: { style: 'thick', color: { argb: 'FF000000' } }
    },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD0D0D0' } }
  },

  // Estilo para datos de conceptos
  conceptDataStyle: {
    font: { size: 10 },
    alignment: { horizontal: 'left', vertical: 'middle' },
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    }
  },

  // Estilo para montos
  amountStyle: {
    numFmt: FORMATO_PESOS,
    font: { size: 10 },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    }
  },

  // Estilo para celdas vacías con bordes
  emptyStyle: {
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    }
  },

  // Estilo para descuentos (fondo naranja claro)
  discountStyle: {
    font: { size: 10 },
    alignment: { horizontal: 'left', vertical: 'middle' },
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFD4B3' } }
  },

  // Estilo para montos de descuentos
  discountAmountStyle: {
    numFmt: FORMATO_PESOS,
    font: { size: 10 },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFD4B3' } }
  },

  // Estilo para subtotales
  subtotalStyle: {
    numFmt: FORMATO_PESOS,
    font: { bold: true, size: 11 },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: {
      top: { style: 'thick', color: { argb: 'FF000000' } },
      left: { style: 'thick', color: { argb: 'FF000000' } },
      bottom: { style: 'thick', color: { argb: 'FF000000' } },
      right: { style: 'thick', color: { argb: 'FF000000' } }
    },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6E6E6' } }
  },

  // Estilo para el sueldo total (verde destacado)
  salaryTotalStyle: {
    numFmt: FORMATO_PESOS,
    font: { bold: true, size: 14, color: { argb: 'FFFFFFFF' } },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: {
      top: { style: 'thick', color: { argb: 'FF000000' } },
      left: { style: 'thick', color: { argb: 'FF000000' } },
      bottom: { style: 'thick', color: { argb: 'FF000000' } },
      right: { style: 'thick', color: { argb: 'FF000000' } }
    },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E8B57' } } // Verde
  },

  // Estilo para encabezado de comentarios
  commentsHeaderStyle: {
    font: { bold: true, size: 12 },
    alignment: { horizontal: 'left', vertical: 'middle' },
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    }
  },

  // Estilo para contenido de comentarios
  commentsContentStyle: {
    font: { size: 11 },
    alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
    border: {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    }
  }
};

/**
 * Configuración de columnas del Excel
 */
export const ColumnConfig = [
  { width: 12 },  // A - Item/Concepto (antes C)
  { width: 12 },  // B - Oficina (antes D)
  { width: 8 },   // C - Grupo (antes E)
  { width: 8 },   // D - Nivel (antes F)
  { width: 18 },  // E - Detalle (antes G)
  { width: 18 },  // F - Remuneración con aporte (antes H)
  { width: 15 }   // G - Descuento (antes I)
];

/**
 * Alturas de filas específicas
 */
export const RowHeights = {
  title: 30,
  tableHeader: 30,
  salaryTotal: 35,
  comments: 40
};
