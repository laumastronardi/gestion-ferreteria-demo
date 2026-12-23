// Métodos de pago disponibles.
// Este es el vocabulario canónico: coincide con los tenders que reporta Clover
// (ver server/services/clover/tenderMap.js). Cambiar un valor acá obliga a migrar
// los datos existentes en daily_sales.
export const PAYMENT_METHODS = {
  efectivo: 'efectivo',
  debito: 'debito',
  credito: 'credito',
  transferencia: 'transferencia',
  qr_digital: 'qr_digital',
  prepaga: 'prepaga',
  otros: 'otros'
};

export const PAYMENT_METHOD_LABELS = {
  efectivo: 'Efectivo',
  debito: 'Débito',
  credito: 'Crédito',
  transferencia: 'Transferencia',
  qr_digital: 'QR/Digital',
  prepaga: 'Prepaga',
  otros: 'Otros'
};

// Tipos de tarjeta/servicio disponibles.
// 'billetera' es el QR cobrado con billetera virtual: Clover informa cardType
// 'OTHER' sin decir cuál (MODO, MercadoPago, Cuenta DNI...), así que es lo único
// que se puede afirmar. Distingue esas ventas del QR pagado con tarjeta.
export const CARD_TYPES = {
  visa: 'visa',
  mastercard: 'mastercard',
  billetera: 'billetera',
  mercadopago: 'mercadopago'
};

export const CARD_TYPE_LABELS = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  billetera: 'Billetera',
  mercadopago: 'MercadoPago'
};
