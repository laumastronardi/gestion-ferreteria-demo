// Fechas relativas a hoy para armar datos de prueba.
// Usalas cuando lo que se prueba depende del día en que corre el test (vencimientos,
// "hace N días"): con una fecha fija, el test pasa hasta que esa fecha queda atrás.
// Si la función recibe "hoy" como dato, una fecha fija está bien y es más clara.
import { addDays, getCurrentDateString, formatDateDisplay } from '../utils/dateTime';

/** Hoy en Argentina, como 'AAAA-MM-DD'. */
export const hoy = () => getCurrentDateString();

/** 'AAAA-MM-DD' de hace `dias` días. */
export const haceDias = (dias) => addDays(hoy(), -dias);

/** 'AAAA-MM-DD' de dentro de `dias` días. */
export const dentroDeDias = (dias) => addDays(hoy(), dias);

/** Cómo se ve una fecha 'AAAA-MM-DD' en pantalla: 'DD/MM/AAAA'. */
export const comoSeMuestra = (fecha) => formatDateDisplay(fecha);
