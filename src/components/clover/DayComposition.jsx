import React from 'react';
import { PAYMENT_METHOD_LABELS } from '../../services/dailySalesApi';
import { methodColor, sortByMethodOrder } from './paymentColors';
import { moneyRound as money, dayLabel } from './format';

/**
 * Composición diaria: una barra apilada por día, con los métodos en orden fijo.
 *
 * El largo de cada barra es proporcional al día más grande del rango, así se
 * comparan días entre sí de un vistazo, y los segmentos muestran de qué está hecho
 * cada uno. Reemplaza la tabla plana de 30 filas, que obligaba a sumar mentalmente.
 *
 * Los segmentos no llevan etiqueta adentro: un rótulo por segmento sería ilegible
 * en los chicos y se cortaría. La identidad la da la leyenda, el valor exacto está
 * en la vista de tabla y en el tooltip. Sólo se rotula el total del día, al final
 * de la barra.
 */
export default function DayComposition({ buckets }) {
  const byDay = new Map();
  for (const b of buckets) {
    const day = byDay.get(b.date) || { date: b.date, total: 0, methods: new Map(), payments: 0 };
    day.total += b.amount;
    day.payments += b.payments;
    day.methods.set(b.payment_method, (day.methods.get(b.payment_method) || 0) + b.amount);
    byDay.set(b.date, day);
  }

  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length) return null;

  const max = Math.max(...days.map((d) => d.total));
  const present = [...new Set(buckets.map((b) => b.payment_method))].sort(sortByMethodOrder);

  return (
    <div>
      {/* La leyenda va siempre que haya 2 o más series: la identidad nunca
          depende de acordarse del color. */}
      {present.length > 1 && (
        <div className="flex flex-wrap gap-x-5 gap-y-2 mb-5">
          {present.map((m) => (
            <div key={m} className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: methodColor(m) }}
              />
              <span className="text-xs text-gray-300">{PAYMENT_METHOD_LABELS[m] || m}</span>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {days.map((day) => {
          const { wd, dm } = dayLabel(day.date);
          const segments = [...day.methods.entries()]
            .sort((a, b) => sortByMethodOrder(a[0], b[0]))
            .filter(([, amount]) => amount > 0);

          return (
            <div key={day.date} className="flex items-center gap-4">
              <div className="w-20 flex-shrink-0 text-right">
                <div className="text-xs text-gray-400 leading-tight">{wd}</div>
                <div className="text-sm text-gray-200 tabular-nums leading-tight">{dm}</div>
              </div>

              {/* Ancho relativo al día más grande. El gap de 2px deja ver la
                  superficie entre segmentos: eso los separa, no un borde. */}
              <div className="flex-1 min-w-0">
                <div className="flex" style={{ width: `${(day.total / max) * 100}%`, gap: '2px' }}>
                  {segments.map(([method, amount], i) => (
                    <div
                      key={method}
                      className="h-3"
                      style={{
                        backgroundColor: methodColor(method),
                        flexGrow: amount,
                        flexBasis: 0,
                        minWidth: '3px',
                        // extremo del dato redondeado, base cuadrada
                        borderTopRightRadius: i === segments.length - 1 ? '4px' : 0,
                        borderBottomRightRadius: i === segments.length - 1 ? '4px' : 0,
                      }}
                      title={`${PAYMENT_METHOD_LABELS[method] || method}: ${money(amount)}`}
                    />
                  ))}
                </div>
              </div>

              <div className="w-32 flex-shrink-0 text-right">
                <div className="text-sm font-medium text-gray-100 tabular-nums">{money(day.total)}</div>
                <div className="text-xs text-gray-500 tabular-nums">{day.payments} pagos</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
