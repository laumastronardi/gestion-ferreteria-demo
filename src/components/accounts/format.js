/** Helpers de presentación del módulo de cuentas corrientes. */

const TZ = 'America/Argentina/Buenos_Aires';

export const STATUS_LABELS = {
  pendiente: 'Pendiente',
  presupuesto_vencido: 'Presupuesto vencido',
  aprobada: 'Aprobada',
  facturada: 'Facturada',
  por_vencer: 'Por vencer',
  vencida: 'Vencida',
  pagada: 'Pagada',
};

/** Estados que ofrece el filtro (presupuesto_vencido llega en la Etapa 5). */
export const FILTER_STATUSES = ['pendiente', 'aprobada', 'facturada', 'por_vencer', 'vencida', 'pagada'];

/** Filtro especial (no es un estado): facturadas con saldo pendiente, vencidas o no. */
export const WITH_BALANCE_FILTER = 'con_saldo';
export const WITH_BALANCE_LABEL = 'Con saldo pendiente';

/** Operación facturada (por vencer / vencida incluidas) con saldo para cobrar. */
export function canCollect(op) {
  return op?.status === 'facturada' && op.active_invoice_count > 0 && op.balance > 0;
}

/** ¿La operación entra en el filtro de estado elegido? (incluye el filtro especial con_saldo). */
export function matchesStatusFilter(op, status) {
  if (!status) return true;
  if (status === WITH_BALANCE_FILTER) return canCollect(op);
  return visibleStatus(op) === status;
}


export const METHOD_LABELS = { transferencia: 'Transferencia', efectivo: 'Efectivo' };

/** Estado que se muestra: el derivado (por_vencer/vencida) si viene, si no el persistido. */
export function visibleStatus(op) {
  return op?.display_status || op?.status;
}

/** 'YYYY-MM-DD' -> 'DD/MM/YYYY' sin pasar por Date (evita corrimientos de zona horaria). */
export function formatDay(ymd) {
  if (!ymd) return '—';
  const [y, m, d] = String(ymd).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const approvalFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** `approved_at` se guarda en UTC ('YYYY-MM-DD HH:MM:SS'); se muestra en hora argentina. */
export function formatUtcDateTime(value) {
  if (!value) return '—';
  const iso = String(value).includes('T') ? String(value) : `${String(value).replace(' ', 'T')}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(value);
  return approvalFormatter.format(d).replace(',', '');
}

const moneyFormatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });

export function formatMoney(n) {
  if (n == null || n === '') return '—';
  return moneyFormatter.format(Number(n));
}

/** Fecha de hoy en Argentina, como 'YYYY-MM-DD' (valor por defecto del formulario). */
export function todayYmd() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}

export function paymentConditionLabel(customer) {
  if (!customer) return '—';
  if (customer.payment_type === 'plazo') {
    const n = customer.payment_term_days;
    return `Plazo ${n} ${n === 1 ? 'día' : 'días'}`;
  }
  return 'Contado';
}

/** Primer nombre para la línea compacta de aprobación ("07/11/2026 · Ana"). */
export function firstName(fullName) {
  if (!fullName) return '';
  return String(fullName).trim().split(/\s+/)[0];
}

/** Pesos -> centavos enteros (para cuentas de dinero sin errores de punto flotante). */
/**
 * Lo que el usuario tipea en un campo de importe → número (NaN si no es un número).
 * Acepta formato argentino: "14.330,50", "14330,5", "$ 14.330" (punto de miles)
 * y también "14330.5". Los campos de importe son de texto: un input type="number"
 * en Chrome descarta "14.330,50" (queda vacío) y lee "14.330" como 14,33.
 */
export function parseAmountInput(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[$\s]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

export function toCents(v) {
  if (v == null || v === '') return 0;
  const n = parseAmountInput(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/**
 * Mismo split que el servidor (server/services/accounts/balance.js → cashSplit):
 * el redondeo cae en el efectivo y el descuento absorbe la diferencia.
 */
export function cashSplitCents(settleCents, pct) {
  const p = Number(pct) || 0;
  const cashCents = Math.round((settleCents * (100 - p)) / 100);
  return { cashCents, discountCents: settleCents - cashCents };
}

/** 'YYYY-MM-DD' + n días corridos, en UTC (vista previa del vencimiento). */
export function addDaysYmd(ymd, n) {
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d + Number(n))).toISOString().slice(0, 10);
}
