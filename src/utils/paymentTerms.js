// src/utils/paymentTerms.js
// Utilidades para manejo de plazos de pago y vencimientos

import { addDays, createSafeDate } from './dateTime';

// Los vencimientos se comparan por día: la factura que vence hoy recién está vencida mañana.
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * Calcula la fecha de vencimiento de una factura
 * @param {string} invoiceDate - Fecha de la factura en formato ISO
 * @param {number} paymentTermDays - Días de plazo para el pago
 * @returns {Date} - Fecha de vencimiento
 */
export const calculateDueDate = (invoiceDate, paymentTermDays = 30) => {
  if (!invoiceDate) return null;
  
  const dueDateString = addDays(invoiceDate, paymentTermDays);
  return dueDateString ? createSafeDate(dueDateString) : null;
};

/**
 * Verifica si una factura está vencida
 * @param {string} invoiceDate - Fecha de la factura
 * @param {number} paymentTermDays - Días de plazo para el pago
 * @param {Date} currentDate - Fecha actual (opcional, por defecto Date.now())
 * @returns {boolean} - True si está vencida
 */
export const isInvoiceOverdue = (invoiceDate, paymentTermDays = 30, currentDate = new Date()) => {
  if (!invoiceDate) return false;
  
  const dueDate = calculateDueDate(invoiceDate, paymentTermDays);
  if (!dueDate) return false;
  
  return startOfDay(currentDate) > dueDate;
};

/**
 * Calcula los días de atraso de una factura
 * @param {string} invoiceDate - Fecha de la factura
 * @param {number} paymentTermDays - Días de plazo para el pago
 * @param {Date} currentDate - Fecha actual (opcional)
 * @returns {number} - Días de atraso (0 si no está vencida)
 */
export const getDaysOverdue = (invoiceDate, paymentTermDays = 30, currentDate = new Date()) => {
  if (!invoiceDate) return 0;
  
  const dueDate = calculateDueDate(invoiceDate, paymentTermDays);
  if (!dueDate) return 0;
  
  const today = startOfDay(currentDate);
  if (today <= dueDate) return 0;
  
  const diffTime = today.getTime() - dueDate.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  
  return diffDays;
};

/**
 * Obtiene el estado de vencimiento de una factura
 * @param {Object} invoice - Objeto de factura con fecha y proveedor
 * @returns {Object} - Estado del vencimiento
 */
export const getInvoicePaymentStatus = (invoice) => {
  if (!invoice || !invoice.suppliers) {
    return {
      isOverdue: false,
      daysOverdue: 0,
      dueDate: null,
      status: 'unknown'
    };
  }

  // Si la factura ya está pagada, no mostrar como vencida
  if (invoice.payment_status === 'Pagado') {
    return {
      isOverdue: false,
      daysOverdue: 0,
      dueDate: calculateDueDate(invoice.invoice_date, invoice.suppliers.payment_term_days !== null && invoice.suppliers.payment_term_days !== undefined ? invoice.suppliers.payment_term_days : 30),
      status: 'paid'
    };
  }

  const paymentTermDays = invoice.suppliers.payment_term_days !== null && invoice.suppliers.payment_term_days !== undefined ? invoice.suppliers.payment_term_days : 30;
  const dueDate = calculateDueDate(invoice.invoice_date, paymentTermDays);
  const isOverdue = isInvoiceOverdue(invoice.invoice_date, paymentTermDays);
  const daysOverdue = getDaysOverdue(invoice.invoice_date, paymentTermDays);

  let status = 'pending';
  if (isOverdue) {
    status = 'overdue'; // Cualquier factura vencida
  } else {
    // Calcular días hasta vencimiento
    const today = new Date();
    const diffTime = dueDate.getTime() - today.getTime();
    const daysUntilDue = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (daysUntilDue <= 7) {
      status = 'due_soon'; // Vence en menos de 7 días
    } else {
      status = 'pending'; // Más de 7 días hasta vencimiento
    }
  }

  return {
    isOverdue,
    daysOverdue,
    dueDate,
    status,
    paymentTermDays
  };
};

/**
 * Obtiene el color y estilo para el estado de vencimiento
 * @param {string} status - Estado del vencimiento
 * @returns {Object} - Clases CSS para el estado
 */
export const getOverdueStatusStyles = (status) => {
  const styles = {
    paid: {
      bg: '', // Sin color de fondo para pagadas
      text: 'text-gray-700 dark:text-gray-300',
      border: '',
      icon: '✓'
    },
    pending: {
      bg: 'bg-gray-400 dark:bg-gray-500', // Gris para más de 7 días
      text: 'text-white',
      border: 'border-gray-500 dark:border-gray-600',
      icon: '⏳'
    },
    due_soon: {
      bg: 'bg-yellow-600 dark:bg-yellow-700', // Amarillo oscuro para menos de 7 días (mejor contraste)
      text: 'text-white',
      border: 'border-yellow-700 dark:border-yellow-800',
      icon: '⚠️'
    },
    overdue: {
      bg: 'bg-red-500 dark:bg-red-600', // Rojo para vencidas
      text: 'text-white',
      border: 'border-red-600 dark:border-red-700',
      icon: '❗'
    },
    unknown: {
      bg: 'bg-gray-300 dark:bg-gray-600',
      text: 'text-gray-700 dark:text-gray-200',
      border: 'border-gray-400 dark:border-gray-500',
      icon: '?'
    }
  };

  return styles[status] || styles.unknown;
};