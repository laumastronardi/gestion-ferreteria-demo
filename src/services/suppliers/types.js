// src/services/suppliers/types.js

export const INVOICE_TYPES = {
  INVOICE: 'invoice',
  CREDIT_NOTE: 'credit_note'
};

export const INVOICE_TYPE_LABELS = {
  invoice: 'Factura',
  credit_note: 'Nota de crédito'
};

// Estados de pago de facturas
export const PAYMENT_STATUS = {
  PENDING: 'A pagar',
  PREPARED: 'preparado', 
  PAID: 'Pagado'
};

export const PAYMENT_STATUS_LABELS = {
  'A pagar': 'A pagar',
  'preparado': 'Preparado',
  'Pagado': 'Pagado'
};

export const PAYMENT_STATUS_COLORS = {
  'A pagar': 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  'preparado': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
  'Pagado': 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
};

/** El tipo sale del signo del monto: las notas de crédito se cargan en negativo. */
export function calculateInvoiceType(netAmount) {
  return Number(netAmount) < 0 ? INVOICE_TYPES.CREDIT_NOTE : INVOICE_TYPES.INVOICE;
}
