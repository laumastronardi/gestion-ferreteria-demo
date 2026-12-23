import { formatMoney } from './format';

/**
 * Teléfono cargado del cliente → número para WhatsApp (wa.me), o null si no sirve.
 * Pensado para Argentina: "221 15 456-1234", "0221 4561234", "+54 9 11 1234-5678"
 * → "5492214561234". Saca el 0 de la característica y el 15 del celular.
 */
export function whatsappNumber(phone) {
  let d = String(phone ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);

  let national;
  if (d.startsWith('54') && d.length >= 12) {
    national = d.slice(2);
    if (national.startsWith('9')) national = national.slice(1);
  } else {
    national = d;
  }
  if (national.startsWith('0')) national = national.slice(1);

  // Característica (2 a 4 dígitos) + 15 + número: se saca el 15.
  if (national.length === 12) {
    for (const areaLen of [2, 3, 4]) {
      if (national.slice(areaLen, areaLen + 2) === '15') {
        national = national.slice(0, areaLen) + national.slice(areaLen + 2);
        break;
      }
    }
  }
  if (national.length === 10) return `549${national}`;
  return null;
}

const LABELS = { presupuesto: 'presupuesto', factura: 'factura' };

/** Mensaje que acompaña al PDF (editable en el modal). */
export function documentMessage({ document, number, amount, customerName }) {
  const article = document === 'factura' ? 'la' : 'el';
  const parts = [`Hola ${customerName || ''}`.trim() + ',', `te enviamos ${article} ${LABELS[document]}`];
  if (number) parts.push(`Nº ${number}`);
  if (amount != null && amount !== '') parts.push(`por ${formatMoney(amount)}`);
  return `${parts.join(' ')}. Va adjunto en PDF.\n\nSaludos,\nFerretería Demo`;
}

/** Nombre del archivo adjunto: "Presupuesto 00000773.pdf". */
export function documentFileName({ document, number }) {
  const label = document === 'factura' ? 'Factura' : 'Presupuesto';
  const safe = String(number || '').replace(/[^\w.\- ]+/g, '_').slice(0, 60);
  return `${label}${safe ? ` ${safe}` : ''}.pdf`;
}
