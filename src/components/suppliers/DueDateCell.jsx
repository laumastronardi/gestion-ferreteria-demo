// src/components/suppliers/DueDateCell.jsx
import React from 'react';
import { getInvoicePaymentStatus, getOverdueStatusStyles } from '../../utils/paymentTerms';
import { formatDateDisplay } from '../../utils/dateTime';

/**
 * Componente que muestra la fecha de vencimiento con colores de fondo según el estado
 */
const DueDateCell = ({ invoice }) => {
  const paymentStatus = getInvoicePaymentStatus(invoice);
  const styles = getOverdueStatusStyles(paymentStatus.status);

  const getStatusMessage = () => {
    switch (paymentStatus.status) {
      case 'paid':
        return 'Factura pagada';
      case 'due_soon':
        return `Vence próximamente (en ${Math.ceil((paymentStatus.dueDate - new Date()) / (1000 * 60 * 60 * 24))} días)`;
      case 'overdue':
        return `Vencida (hace ${paymentStatus.daysOverdue} días)`;
      case 'pending':
        return `Pendiente de pago - Plazo: ${paymentStatus.paymentTermDays} días`;
      default:
        return 'Estado desconocido';
    }
  };

  const getTooltip = () => {
    const statusMessage = getStatusMessage();
    if (!paymentStatus.dueDate) {
      return `${statusMessage} - Fecha de vencimiento no disponible`;
    }
    
    return `${statusMessage} - Fecha de vencimiento: ${formatDateDisplay(paymentStatus.dueDate)}`;
  };

  // Si no hay fecha de vencimiento, mostrar un indicador neutro
  if (!paymentStatus.dueDate) {
    return (
      <div
        className="inline-flex items-center justify-center px-2 py-1 rounded text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-600 min-w-[80px]"
        title={getTooltip()}
      >
        Sin fecha
      </div>
    );
  }

  // Si la factura está pagada, mostrar sin color de fondo
  if (paymentStatus.status === 'paid') {
    return (
      <div
        className="inline-flex items-center justify-center px-2 py-1 text-xs font-medium text-gray-700 dark:text-gray-300 min-w-[80px] cursor-help"
        title={getTooltip()}
      >
        {formatDateDisplay(paymentStatus.dueDate)}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center px-2 py-1 rounded text-xs font-medium ${styles.bg} ${styles.text} ${styles.border} border min-w-[80px] cursor-help`}
      title={getTooltip()}
    >
      {formatDateDisplay(paymentStatus.dueDate)}
    </div>
  );
};

export default DueDateCell;