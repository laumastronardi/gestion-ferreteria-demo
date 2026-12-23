// src/utils/exportUtils.js
import { importOrExplain } from './lazyWithReload';

/**
 * Exporta los datos del recibo a un archivo Excel con formato profesional similar al recibo gubernamental
 */
export async function exportToExcel(summaryData, employeeName) {
  try {
    // La librería de Excel pesa: se baja recién al exportar
    const { generateExcel } = await importOrExplain(() => import('./excel'));
    await generateExcel(summaryData, employeeName);
  } catch (error) {
    console.error('Error al exportar a Excel:', error);
    throw error;
  }
}
