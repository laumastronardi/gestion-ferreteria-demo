/**
 * Datos de ejemplo, todos inventados. Las fechas son relativas a hoy para que
 * siempre haya facturas al día, por vencer y vencidas.
 */
export const USERS = [
  { id: 'demo-admin', email: 'admin@demo.test', full_name: 'Ana Administradora', role: 'admin', is_active: 1 },
  { id: 'demo-empleado', email: 'empleado@demo.test', full_name: 'Ernesto Empleado', role: 'empleado', is_active: 1 },
];

export const SETTINGS = { budget_validity_days: 7, due_soon_threshold_days: 3, cash_discount_pct: 10 };

export const CUSTOMERS = [
  { name: 'Constructora Ejemplo Norte', code: '101', email: 'compras@norte.test', payment_type: 'plazo', payment_term_days: 30 },
  { name: 'Pinturas de Prueba', code: '102', email: 'admin@pinturas.test', payment_type: 'plazo', payment_term_days: 15 },
  { name: 'Consorcio Edificio Ficticio', code: '103', payment_type: 'plazo', payment_term_days: 30 },
  { name: 'Taller Modelo', code: '104', payment_type: 'contado' },
  { name: 'Escuela Imaginaria', code: '105', email: 'coop@escuela.test', payment_type: 'plazo', payment_term_days: 60 },
  { name: 'Juana Inventada', code: '106', payment_type: 'contado' },
];

/**
 * customer: índice en CUSTOMERS · daysAgo: antigüedad del presupuesto ·
 * invoice/pay: días atrás en que se facturó y se pagó.
 */
export const OPERATIONS = [
  { customer: 0, daysAgo: 2, total: 486500, channel: 'whatsapp' },
  { customer: 3, daysAgo: 1, total: 92300.5, channel: 'mail' },
  { customer: 1, daysAgo: 5, total: 215000, channel: 'whatsapp', approved: true },
  { customer: 0, daysAgo: 48, total: 1250000, channel: 'mail', invoice: 44 },
  { customer: 1, daysAgo: 16, total: 328900, channel: 'whatsapp', invoice: 13 },
  { customer: 2, daysAgo: 12, total: 745200, channel: 'mail', invoice: 10, pay: [{ daysAgo: 3, amount: 300000, method: 'transferencia' }] },
  { customer: 4, daysAgo: 25, total: 1980000, channel: 'mail', invoice: 20 },
  { customer: 3, daysAgo: 9, total: 64000, channel: 'whatsapp', invoice: 8, pay: [{ daysAgo: 8, amount: 64000, method: 'efectivo' }] },
  { customer: 2, daysAgo: 70, total: 512750, channel: 'mail', invoice: 66, pay: [{ daysAgo: 40, amount: 512750, method: 'transferencia' }] },
  { customer: 5, daysAgo: 4, total: 38900, channel: 'whatsapp', invoice: 4 },
];
