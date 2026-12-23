import { parseAccountsKey, ACCOUNTS_KINDS } from './keys.js';

/**
 * Validación pura de los payloads del módulo de cuentas corrientes. Devuelve
 * `{ ok, errors, value }`: `errors` es un mapa campo -> mensaje (para mostrar
 * el error al lado de cada campo) y `value` el payload normalizado, listo
 * para insertar. Sin acceso a base ni a S3, así se testea con vitest.
 */

export const PAYMENT_TYPES = ['contado', 'plazo'];
export const CHANNELS = ['whatsapp', 'mail'];
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const PAYMENT_METHODS = ['transferencia', 'efectivo'];

/** Rango válido de cada configuración (enteros: `account_settings.int_value` es INT). */
export const SETTING_RANGES = {
  budget_validity_days: { min: 1, max: 365, msg: 'Tiene que ser un número entero de días entre 1 y 365' },
  due_soon_threshold_days: { min: 1, max: 365, msg: 'Tiene que ser un número entero de días entre 1 y 365' },
  cash_discount_pct: { min: 0, max: 100, msg: 'Tiene que ser un porcentaje entero entre 0 y 100' },
};
export const SETTING_KEYS = Object.keys(SETTING_RANGES);

/** Tope de DECIMAL(14,2). */
const MAX_AMOUNT = 999_999_999_999.99;

const TERM_DAYS_MSG = 'El plazo tiene que ser un número entero de días mayor a cero';

function optionalText(v, max) {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  return s.slice(0, max);
}

/** Entero estricto: acepta 30 o "30"; rechaza 0.5, "30d", "", null. */
function parseStrictInt(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? v : NaN;
  if (typeof v === 'string' && /^\s*-?\d+\s*$/.test(v)) return Number(v.trim());
  return NaN;
}

function isValidIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Número con coma o punto decimal; NaN si no es un número. */
function parseNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string' || !v.trim()) return NaN;
  return Number(v.trim().replace(',', '.'));
}

/** Importe obligatorio mayor a cero, redondeado a centavos. */
function parseRequiredAmount(v, msg) {
  const n = parseNumber(v);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_AMOUNT) return { error: msg };
  const value = Math.round(n * 100) / 100;
  if (value <= 0) return { error: msg };
  return { value };
}

function parseOptionalAmount(v) {
  if (v == null || v === '') return { value: null };
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return { error: 'El total tiene que ser un número mayor o igual a cero' };
  return { value: Math.round(n * 100) / 100 };
}

export function validateCustomer(body = {}) {
  const errors = {};
  const name = optionalText(body.name, 255);
  if (!name) errors.name = 'El nombre es obligatorio';

  const paymentType = body.payment_type;
  let paymentTermDays = null;
  if (!PAYMENT_TYPES.includes(paymentType)) {
    errors.payment_type = 'Elegí la condición de pago: contado o plazo';
  } else if (paymentType === 'plazo') {
    const n = parseStrictInt(body.payment_term_days);
    if (!Number.isInteger(n) || n <= 0) errors.payment_term_days = TERM_DAYS_MSG;
    else paymentTermDays = n;
  }

  const email = optionalText(body.email, 255);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'El email no es válido';

  // Código del sistema de facturación ("(133) NOMBRE"): solo dígitos, sin ceros a la izquierda.
  const rawCode = optionalText(body.code, 20);
  let code = null;
  if (rawCode) {
    if (!/^\d+$/.test(rawCode)) errors.code = 'El código tiene que ser un número';
    else code = rawCode.replace(/^0+(?=\d)/, '');
  }

  const value = {
    name,
    code,
    payment_type: paymentType,
    // Contado nunca lleva días, aunque el cliente los mande.
    payment_term_days: paymentType === 'plazo' ? paymentTermDays : null,
    phone: optionalText(body.phone, 50),
    email,
    cuit: optionalText(body.cuit, 20),
    notes: optionalText(body.notes, 2000),
  };

  return { ok: Object.keys(errors).length === 0, errors, value };
}

/** `folder`: carpeta de la base actual (DB_NAME); la clave del PDF tiene que ser de esa carpeta. */
export function validateOperation(body = {}, { folder } = {}) {
  const errors = {};

  const customerId = parseStrictInt(body.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) errors.customer_id = 'Elegí un cliente';

  // El canal ya no se pide en el formulario; se acepta (opcional) por compatibilidad.
  if (body.channel != null && body.channel !== '' && !CHANNELS.includes(body.channel)) errors.channel = 'Canal desconocido';

  if (!isValidIsoDate(body.budget_date)) errors.budget_date = 'Ingresá una fecha válida';

  if (!parseAccountsKey(body.pdf_key, folder, 'presupuestos')) errors.pdf_key = 'Subí el PDF del presupuesto';

  const amount = parseOptionalAmount(body.total_amount);
  if (amount.error) errors.total_amount = amount.error;

  const value = {
    customer_id: customerId,
    channel: CHANNELS.includes(body.channel) ? body.channel : null,
    budget_date: body.budget_date,
    pdf_key: body.pdf_key,
    pdf_name: optionalText(body.pdf_name, 255),
    budget_number: optionalText(body.budget_number, 50),
    total_amount: amount.value ?? null,
  };

  return { ok: Object.keys(errors).length === 0, errors, value };
}

/**
 * Factura (adjuntar o "Nueva factura"). `folder`: carpeta de la base actual; la
 * clave del PDF tiene que ser de esa carpeta y de tipo `facturas`. Con
 * `requireCustomer` (alta de operación desde la factura) exige también el cliente.
 */
export function validateInvoice(body = {}, { folder, requireCustomer = false } = {}) {
  const errors = {};

  let customerId = null;
  if (requireCustomer) {
    customerId = parseStrictInt(body.customer_id);
    if (!Number.isInteger(customerId) || customerId <= 0) errors.customer_id = 'Elegí un cliente';
  }

  const invoiceNumber = optionalText(body.invoice_number, 50);
  if (!invoiceNumber) errors.invoice_number = 'Ingresá el número de factura';

  if (!isValidIsoDate(body.invoice_date)) errors.invoice_date = 'Ingresá una fecha válida';

  const amount = parseRequiredAmount(body.amount, 'El monto tiene que ser un número mayor a cero');
  if (amount.error) errors.amount = amount.error;

  if (!parseAccountsKey(body.pdf_key, folder, 'facturas')) errors.pdf_key = 'Subí el PDF de la factura';

  const value = {
    invoice_number: invoiceNumber,
    remito_number: optionalText(body.remito_number, 50),
    invoice_date: body.invoice_date,
    amount: amount.value ?? null,
    pdf_key: body.pdf_key,
    pdf_name: optionalText(body.pdf_name, 255),
  };
  if (requireCustomer) value.customer_id = customerId;

  return { ok: Object.keys(errors).length === 0, errors, value };
}

/**
 * Pago. `amount_settled` es cuánto saldo cancela (efectivo + descuento); el
 * split lo calcula el servidor (balance.cashSplit). En efectivo el % de
 * descuento es opcional: si no viene se usa `defaultDiscountPct`
 * (configuración `cash_discount_pct`). En transferencia nunca hay descuento.
 */
export function validatePayment(body = {}, { defaultDiscountPct = 0 } = {}) {
  const errors = {};

  const method = body.method;
  if (!PAYMENT_METHODS.includes(method)) errors.method = 'Elegí el medio: transferencia o efectivo';

  // Cada pago se asocia a una factura de la operación (que exista y esté activa lo verifica la ruta).
  const invoiceId = parseStrictInt(body.invoice_id);
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) errors.invoice_id = 'Elegí la factura que se paga';

  if (!isValidIsoDate(body.payment_date)) errors.payment_date = 'Ingresá una fecha válida';

  const amount = parseRequiredAmount(body.amount_settled, 'El monto a saldar tiene que ser un número mayor a cero');
  if (amount.error) errors.amount_settled = amount.error;

  let discountPct = null;
  if (method === 'efectivo') {
    const raw = body.discount_pct == null || body.discount_pct === '' ? defaultDiscountPct : body.discount_pct;
    const n = parseNumber(raw);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      errors.discount_pct = 'El descuento tiene que ser un porcentaje entre 0 y 100';
    } else {
      discountPct = Math.round(n * 100) / 100;
    }
  }

  const value = {
    invoice_id: Number.isInteger(invoiceId) ? invoiceId : null,
    method,
    payment_date: body.payment_date,
    amount_settled: amount.value ?? null,
    discount_pct: discountPct,
  };

  return { ok: Object.keys(errors).length === 0, errors, value };
}

/**
 * Pedido de subida: nombre terminado en .pdf, tamaño entre 1 byte y 10 MB y
 * tipo de PDF (`presupuestos` por defecto, así la UI de la Etapa 1 no cambia).
 */
export function validateUploadRequest(body = {}) {
  const errors = {};
  const kind = body.kind == null || body.kind === '' ? 'presupuestos' : body.kind;
  if (!ACCOUNTS_KINDS.includes(kind)) errors.kind = 'Tipo de PDF desconocido';

  const filename = typeof body.filename === 'string' ? body.filename.trim() : '';
  if (!/\.pdf$/i.test(filename)) errors.filename = 'El archivo tiene que ser un PDF';

  const size = parseStrictInt(body.size);
  if (!Number.isInteger(size) || size <= 0) errors.size = 'El archivo está vacío';
  else if (size > MAX_PDF_BYTES) errors.size = 'El PDF no puede pesar más de 10 MB';

  return { ok: Object.keys(errors).length === 0, errors, value: { filename, size, kind } };
}

export function validateSetting(key, body = {}) {
  const range = Object.hasOwn(SETTING_RANGES, key) ? SETTING_RANGES[key] : null;
  if (!range) return { ok: false, errors: { key: 'Configuración desconocida' } };
  const n = parseStrictInt(body.value);
  if (!Number.isInteger(n) || n < range.min || n > range.max) {
    return { ok: false, errors: { value: range.msg } };
  }
  return { ok: true, errors: {}, value: n };
}

export const SEND_DOCUMENTS = ['presupuesto', 'factura'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Envío por mail de un presupuesto (id de la versión) o una factura (id de la factura).
 * `to` acepta varias direcciones separadas por coma o punto y coma (máx. 5).
 */
export function validateSendMail(body = {}) {
  const errors = {};
  const document = SEND_DOCUMENTS.includes(body.document) ? body.document : null;
  if (!document) errors.document = 'Documento inválido';
  const id = parseStrictInt(body.id);
  if (!(id > 0)) errors.id = 'Documento inválido';

  const to = String(body.to ?? '')
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!to.length) errors.to = 'Ingresá el mail del cliente';
  else if (to.length > 5) errors.to = 'Hasta 5 direcciones';
  else if (!to.every((e) => EMAIL_RE.test(e) && e.length <= 255)) errors.to = 'Hay un mail que no es válido';

  const message = optionalText(body.message, 5000);
  return { errors, value: { document, id, to, message } };
}
