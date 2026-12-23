import React, { useState } from 'react';
import { Button } from './ui/Button';
import { exportToExcel } from '../utils/exportUtils';

export function ExportButtons({ summary, employeeName, className = "" }) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    if (!summary || !employeeName) return;
    
    setIsExporting(true);
    try {
      await exportToExcel(summary, employeeName);
    } catch (error) {
      console.error('Error al exportar a Excel:', error);
      alert(error.userMessage || 'Error al generar el archivo Excel. Por favor intenta nuevamente.');
    } finally {
      setIsExporting(false);
    }
  };

  if (!summary || !employeeName) {
    return null;
  }

  return (
    <div className={`flex gap-2 ${className}`}>
      <Button
        variant="outline"
        size="sm"
        onClick={handleExportExcel}
        disabled={isExporting}
        className="flex items-center gap-2"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
        {isExporting ? 'Generando...' : 'Excel'}
      </Button>
    </div>
  );
}
