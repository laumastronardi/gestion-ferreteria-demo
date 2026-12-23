import {
  resolveTender,
  CARD_TYPE_MAP,
  WALLET_CARD_TYPE,
} from './tenderMap.js';

/**
 * Traduce un pago de Clover al vocabulario de daily_sales.
 *
 * Función pura: no toca red ni base de datos, así se testea con fixtures.
 *
 * @param {object} payment - pago de la API con `tender` y `cardTransaction` expandidos
 * @returns {{ payment_method: string, card_type: string|null, known: boolean }|null}
 *          `null` si el pago debe ignorarse (efectivo, que se carga a mano)
 */
export function mapPayment(payment) {
  const { method, known } = resolveTender(payment?.tender);
  if (method === null) return null;

  return {
    payment_method: method,
    card_type: resolveCardType(method, payment?.cardTransaction),
    known,
  };
}

/**
 * card_type según la marca que informa Clover.
 *
 * El QR PosNet es el caso especial: acepta tarjetas (Clover las identifica como
 * VISA/MC) y billeteras virtuales (Clover informa 'OTHER' sin decir cuál). Sin
 * marca reconocible se registra como 'billetera', que distingue esas ventas de
 * las del QR pagadas con tarjeta.
 */
function resolveCardType(method, cardTransaction) {
  const raw = cardTransaction?.cardType;
  const mapped = raw ? CARD_TYPE_MAP[String(raw).toUpperCase()] : undefined;

  if (mapped) return mapped;
  if (method === 'qr_digital') return WALLET_CARD_TYPE;
  return null;
}

/**
 * Descripción de un pago que no se pudo clasificar, para el reporte `unmapped`.
 * Sirve para que la UI avise "apareció un tender nuevo" en vez de sumarlo
 * silenciosamente a `otros`.
 */
export function describeUnmapped(payment) {
  const t = payment?.tender || {};
  return {
    posnet: payment?.posnet ?? null,   // lo agrega getPaymentsAllPosnets; no viene de Clover
    tender_id: t.id || null,
    tender_label: t.label || null,
    tender_label_key: t.labelKey || null,
    card_type: payment?.cardTransaction?.cardType || null,
  };
}
