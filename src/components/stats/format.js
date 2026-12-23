// Cómo se muestran los importes, porcentajes y fechas en Análisis. Los importes van sin centavos.
import { formatDateDisplay } from '../../utils/dateTime';

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// El "|| 0" es por los negativos que redondean a cero: si no, se vería "-$ 0".
export const formatARS = (amount) => pesos.format(Math.round(amount) || 0);

/** En millones y con un decimal, para que entre en un gráfico: 38.400.000 → '38,4'. */
export const formatMillions = (amount) => oneDecimal.format(Math.round(amount / 1e5) / 10 || 0);

export const formatPct = (pct) => `${oneDecimal.format(Math.round(pct * 10) / 10 || 0)}%`;

/** '22/12', sin el año. */
export const formatDay = (date) => formatDateDisplay(date).slice(0, 5);
