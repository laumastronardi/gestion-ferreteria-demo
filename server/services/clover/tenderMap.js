/**
 * Traducción entre los tenders de Clover y el vocabulario de medios de pago de la app.
 *
 * Se mapea por `tender.id`, no por `tender.label`: los labels son editables desde
 * la terminal, así que un renombre ("Crédito" -> "Credito") rompería un mapeo por
 * texto en silencio y las ventas caerían en `otros`. El id es inmutable.
 *
 * IDs de ejemplo (los reales se obtienen con `npm run clover:discover`). Si algún día se habilita un tender nuevo en la terminal,
 * el sync no se rompe: cae en `otros` y lo reporta en `unmapped` para que aparezca
 * el aviso en la UI.
 */

/** `tender.id` -> payment_method. `null` = ignorar (no se importa). */
export const TENDER_MAP = {
  'DEMOTENDER001': 'debito',      // Tarjeta de débito   — com.clover.tender.debit_card
  'DEMOTENDER002': 'credito',     // Tarjeta de crédito  — com.clover.tender.credit_card
  'DEMOTENDER003': 'qr_digital',  // QR PosNet           — ar.com.fiserv.fiservqr.prod
  'DEMOTENDER004': 'prepaga',     // Prepaid Card        — com.clover.tender.argentina.prepaid

  // El efectivo se carga a mano y este tender está deshabilitado en la terminal.
  // Se ignora explícitamente: si algún día se habilitara, importarlo duplicaría
  // las ventas en efectivo que ya se cargan por la UI.
  'DEMOTENDER005': null,          // Efectivo            — com.clover.tender.cash

  // Posnet 2. Es otro comercio en Clover,
  // así que sus tenders tienen ids propios aunque sean los mismos medios de pago.
  'DEMOTENDER006': 'debito',      // Debit Card          — com.clover.tender.debit_card
  'DEMOTENDER007': 'credito',     // Credit Card         — com.clover.tender.credit_card
  'DEMOTENDER008': 'qr_digital',  // QR PosNet           — ar.com.fiserv.fiservqr.prod
  'DEMOTENDER009': 'prepaga',     // Prepaid Card        — com.clover.tender.argentina.prepaid
};

/**
 * Respaldo por `labelKey` para tenders cuyo id todavía no conocemos. Los labelKey
 * de Clover son estables entre comercios, así que si mañana se reemplaza la
 * terminal (ids nuevos) el sync sigue clasificando bien sin tocar código.
 */
export const LABEL_KEY_MAP = {
  'com.clover.tender.debit_card': 'debito',
  'com.clover.tender.credit_card': 'credito',
  'ar.com.fiserv.fiservqr.prod': 'qr_digital',
  'ar.com.fiserv.fiservqr': 'qr_digital',
  'com.clover.tender.argentina.prepaid': 'prepaga',
  'com.clover.tender.cash': null,
};

/** `cardTransaction.cardType` -> card_type. Lo que no está acá queda en NULL. */
export const CARD_TYPE_MAP = {
  VISA: 'visa',
  MC: 'mastercard',
  MASTERCARD: 'mastercard',
};

/** Método al que van los tenders desconocidos, para no perder plata en silencio. */
export const FALLBACK_METHOD = 'otros';

/**
 * card_type del QR cobrado con billetera. Clover informa cardType 'OTHER' sin decir
 * cuál se usó (MODO, MercadoPago, Cuenta DNI...), así que 'billetera' es lo único
 * que sabemos con certeza; poner 'mercadopago' sería inventar el dato.
 */
export const WALLET_CARD_TYPE = 'billetera';

/**
 * Resuelve el payment_method de un tender.
 * @returns {{ method: string|null, known: boolean }} `method: null` = ignorar.
 */
export function resolveTender(tender) {
  if (!tender) return { method: FALLBACK_METHOD, known: false };

  if (Object.prototype.hasOwnProperty.call(TENDER_MAP, tender.id)) {
    return { method: TENDER_MAP[tender.id], known: true };
  }
  if (Object.prototype.hasOwnProperty.call(LABEL_KEY_MAP, tender.labelKey)) {
    return { method: LABEL_KEY_MAP[tender.labelKey], known: true };
  }
  return { method: FALLBACK_METHOD, known: false };
}
