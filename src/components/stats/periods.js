// Períodos de Análisis: qué parte de cada mes toma un rango y contra qué fechas se compara.
// Todo trabaja con textos 'AAAA-MM-DD' (días) y 'AAAA-MM' (meses), que se comparan y ordenan bien como texto.
import {
  addDays, calculateDaysDifference, createSafeDate, formatDateDisplay, formatDateToISO, getFirstDayOfMonth, getLastDayOfMonth,
} from '../../utils/dateTime';
import { MONTHS } from '../../constants';

export const monthKey = (day) => day.slice(0, 7);

/** El mes que está `count` meses después (o antes, si es negativo). */
export function shiftMonth(key, count) {
  const [year, month] = key.split('-').map(Number);
  return monthKey(formatDateToISO(new Date(year, month - 1 + count, 1)));
}

/** El mismo día, `count` meses después. Si ese mes es más corto, su último día (31/12 → 30/11). */
export function shiftDay(day, count) {
  const month = shiftMonth(monthKey(day), count);
  const last = getLastDayOfMonth(`${month}-01`);
  const shifted = `${month}-${day.slice(8)}`;
  return shifted > last ? last : shifted;
}

/** 'diciembre'; con el año si no es el actual: 'diciembre de 2025'. */
export function monthName(key, today) {
  const [year, month] = key.split('-');
  const name = MONTHS[Number(month) - 1].toLowerCase();
  return year === today.slice(0, 4) ? name : `${name} de ${year}`;
}

/** Un mes entero como rango de fechas. */
export const monthRange = (key) => ({ startDate: `${key}-01`, endDate: getLastDayOfMonth(`${key}-01`) });

/** El mes de un rango que es justo un mes entero, o null si es otra cosa. */
export function wholeMonth({ startDate, endDate }) {
  const key = monthKey(startDate);
  const month = monthRange(key);
  return startDate === month.startDate && endDate === month.endDate ? key : null;
}

/** Un período en palabras, para decir contra qué se compara: 'noviembre', 'del 1 al 22 de noviembre'. */
export function describeRange({ startDate, endDate }, today) {
  const month = wholeMonth({ startDate, endDate });
  if (month) return monthName(month, today);
  const key = monthKey(startDate);
  if (key !== monthKey(endDate)) return `del ${formatDateDisplay(startDate)} al ${formatDateDisplay(endDate)}`;
  const [from, to] = [startDate, endDate].map((day) => Number(day.slice(8)));
  return from === to ? `el ${from} de ${monthName(key, today)}` : `del ${from} al ${to} de ${monthName(key, today)}`;
}

/** Los meses que toca un rango y qué parte de cada uno: 1 es el mes entero. No incluye meses que no empezaron. */
export function monthShares({ startDate, endDate }, today) {
  const shares = [];
  if (startDate > endDate) return shares;
  const last = monthKey(endDate < today ? endDate : today);
  for (let key = monthKey(startDate); key <= last; key = shiftMonth(key, 1)) {
    const first = `${key}-01`;
    const end = getLastDayOfMonth(first);
    const from = startDate > first ? startDate : first;
    const to = endDate < end ? endDate : end;
    const days = calculateDaysDifference(from, to) + 1;
    shares.push({ key, share: Math.min(1, days / Number(end.slice(8))) });
  }
  return shares;
}

/** Si las fechas se eligieron al revés, las da vuelta. Una punta vacía queda como está. */
export const orderRange = ({ startDate, endDate }) =>
  (startDate && endDate && startDate > endDate ? { startDate: endDate, endDate: startDate } : { startDate, endDate });

export const isInRange = (day, { startDate, endDate }) => !!day && day >= startDate && day <= endDate;

/** Uno o más meses enteros: noviembre, o el año. */
export const isWholeMonths = ({ startDate, endDate }) =>
  startDate === getFirstDayOfMonth(startDate) && endDate === getLastDayOfMonth(endDate);

/** El período todavía no terminó. Un mes sigue en curso su último día, que todavía puede tener ventas. */
export const isInProgress = (range, today) =>
  range.startDate <= today && (today < range.endDate || (today === range.endDate && isWholeMonths(range)));

// Hasta dónde se puede comparar: un período en curso solo tiene datos hasta hoy.
const lastDayWithData = (range, today) => (isInProgress(range, today) ? today : range.endDate);

/**
 * El período anterior equivalente. Meses completos se comparan con meses completos (diciembre con noviembre, sin
 * tocar octubre); el mes en curso, con los mismos días del anterior; el resto, con la misma cantidad de días.
 */
export function previousRange(range, today) {
  const { startDate, endDate } = range;
  if (isWholeMonths(range)) {
    const start = createSafeDate(startDate);
    const end = createSafeDate(endDate);
    const count = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
    if (isInProgress(range, today)) return { startDate: shiftDay(startDate, -count), endDate: shiftDay(today, -count) };
    return { startDate: shiftDay(startDate, -count), endDate: getLastDayOfMonth(shiftDay(endDate, -count)) };
  }
  const length = calculateDaysDifference(startDate, lastDayWithData(range, today)) + 1;
  return { startDate: addDays(startDate, -length), endDate: addDays(startDate, -1) };
}
