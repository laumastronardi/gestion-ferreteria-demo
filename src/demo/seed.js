/** Datos de ejemplo, todos inventados. Los importes y las fechas los completa buildSeed.js. */
export const USERS = [
  { id: 'demo-admin', email: 'admin@demo.test', full_name: 'Ana Administradora', role: 'admin', is_active: 1 },
  { id: 'demo-empleado', email: 'empleado@demo.test', full_name: 'Ernesto Empleado', role: 'empleado', is_active: 1 },
];

/** rate: valor hora actual. */
export const EMPLOYEES = [
  { name: 'Marcos Ejemplo', role: 'Vendedor', rate: 4900 },
  { name: 'Lucía Prueba', role: 'Administración', rate: 5400 },
  { name: 'Diego Ficticio', role: 'Depósito', rate: 4600 },
  { name: 'Carla Modelo', role: 'Caja', rate: 4700 },
];

/** term: plazo de pago en días · net: importe neto promedio de sus facturas · weight: qué tan seguido se le compra. */
export const SUPPLIERS = [
  { name: 'Bulonera Ejemplo', term: 30, net: 620000, weight: 4 },
  { name: 'Pinturas Ficticias', term: 30, net: 1650000, weight: 3, discount: 5 },
  { name: 'Herramientas Demo', term: 60, net: 1900000, weight: 3 },
  { name: 'Distribuidora Modelo', term: 15, net: 780000, weight: 4 },
  { name: 'Sanitarios de Prueba', term: 30, net: 1100000, weight: 3, iibb: true },
  { name: 'Electricidad Imaginaria', term: 45, net: 1350000, weight: 3 },
  { name: 'Maderas Muestra', term: 15, net: 540000, weight: 2, iva: 10.5 },
  { name: 'Cerrajería Inventada', term: 30, net: 460000, weight: 2 },
  { name: 'Abrasivos Ficción', term: 30, net: 390000, weight: 2 },
  { name: 'Plásticos Prototipo', term: 7, net: 310000, weight: 2 },
  { name: 'Jardín Hipotético', term: 30, net: 700000, weight: 1, iva: 10.5 },
  { name: 'Adhesivos Supuestos', term: 30, net: 430000, weight: 2, discount: 3 },
];

export const CUSTOMERS = [
  { name: 'Constructora Ejemplo Norte', cuit: '30000002010' },
  { name: 'Consorcio Edificio Ficticio', cuit: '30000002029' },
  { name: 'Taller Modelo', cuit: '30000002037' },
  { name: 'Escuela Imaginaria', cuit: '30000002045' },
];

/** Los mismos grupos e ítems que carga server/db/schema.sql. `amount` es lo que se paga por mes; `day`, cuándo. */
export const EXPENSE_GROUPS = [
  { id: 'operativo', label: 'Operativo' },
  { id: 'servicios', label: 'Servicios' },
  { id: 'impuestos', label: 'Impuestos y tasas' },
  { id: 'sindical', label: 'Cargas sociales y sindicales' },
  { id: 'seguros_profesionales', label: 'Seguros y profesionales' },
  { id: 'comisiones', label: 'Comisiones' },
  { id: 'marketing', label: 'Marketing' },
];

export const EXPENSE_TEMPLATES = [
  { id: 'alquiler', label: 'Alquiler', category: 'rent', group_id: 'operativo', amount: 1450000, day: 5 },
  { id: 'luz', label: 'Luz', category: 'utilities', group_id: 'servicios', amount: 185000, day: 12 },
  { id: 'internet', label: 'Internet', category: 'utilities', group_id: 'servicios', amount: 48000, day: 8 },
  { id: 'telefono', label: 'Teléfono', category: 'utilities', group_id: 'servicios', amount: 32000, day: 8 },
  { id: 'iibb', label: 'IIBB', category: 'taxes', group_id: 'impuestos', amount: 860000, day: 18 },
  { id: 'ganancias', label: 'Anticipo Ganancias', category: 'taxes', group_id: 'impuestos', amount: 410000, day: 22 },
  { id: 'seg_e_hig', label: 'Seguridad e Higiene', category: 'taxes', group_id: 'impuestos', amount: 145000, day: 15 },
  { id: 'cargas_sociales', label: 'Cargas Sociales', category: 'payroll_charges', group_id: 'sindical', amount: 980000, day: 10 },
  { id: 'sindicato', label: 'Sindicato', category: 'union_fees', group_id: 'sindical', amount: 96000, day: 15 },
  { id: 'seguro', label: 'Seguro', category: 'insurance', group_id: 'seguros_profesionales', amount: 135000, day: 6 },
  { id: 'contador', label: 'Contador', category: 'professional_fees', group_id: 'seguros_profesionales', amount: 240000, day: 5 },
  { id: 'comisiones_tarjeta', label: 'Comisiones Tarjeta', category: 'bank_fees', group_id: 'comisiones', amount: 720000, day: 20 },
  { id: 'publicidad', label: 'Publicidad online', category: 'marketing', group_id: 'marketing', amount: 150000, day: 3 },
];
