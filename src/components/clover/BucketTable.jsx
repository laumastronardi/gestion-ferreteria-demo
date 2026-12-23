import React from 'react';
import { PAYMENT_METHOD_LABELS, CARD_TYPE_LABELS } from '../../services/dailySalesApi';
import { methodColor, sortByMethodOrder } from './paymentColors';
import { money, dayLabel } from './format';

/**
 * Vista de tabla de los totales: el gemelo exacto de las barras de composición.
 *
 * Existe para que ningún valor quede sólo detrás de un color o un tooltip. Va
 * agrupada por día con subtotal, en vez de una lista plana donde había que sumar
 * a ojo para saber cuánto entró cada jornada.
 */
export default function BucketTable({ buckets }) {
  const byDay = new Map();
  for (const b of buckets) {
    const day = byDay.get(b.date) || { date: b.date, rows: [], total: 0, payments: 0 };
    day.rows.push(b);
    day.total += b.amount;
    day.payments += b.payments;
    byDay.set(b.date, day);
  }
  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wider text-gray-400 border-b border-gray-700">
            <th className="text-left font-medium py-2 pr-4">Método</th>
            <th className="text-left font-medium py-2 pr-4">Tarjeta</th>
            <th className="text-right font-medium py-2 pr-4">Pagos</th>
            <th className="text-right font-medium py-2">Monto</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <React.Fragment key={day.date}>
              {/* El encabezado del día manda sobre el detalle: es el número que
                  se busca al escanear la tabla. */}
              <tr className="border-b border-gray-700">
                <td colSpan={2} className="pt-6 pb-2">
                  <span className="text-lg font-semibold text-gray-100">
                    {dayLabel(day.date).wd} {dayLabel(day.date).dm}
                  </span>
                  <span className="text-xs text-gray-500 ml-2">{day.date}</span>
                </td>
                <td className="pt-6 pb-2 text-right text-xs text-gray-500 tabular-nums">
                  {day.payments} pagos
                </td>
                <td className="pt-6 pb-2 text-right text-lg font-semibold text-gray-100 tabular-nums">
                  {money(day.total)}
                </td>
              </tr>
              {[...day.rows]
                // por método en el orden fijo, y dentro de cada método el monto
                // mayor primero: así lo importante encabeza cada grupo
                .sort((a, b) =>
                  sortByMethodOrder(a.payment_method, b.payment_method) || b.amount - a.amount
                )
                .map((b) => (
                  <tr key={b.external_ref} className="border-b border-gray-800">
                    <td className="py-1.5 pr-4">
                      <span className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: methodColor(b.payment_method) }}
                        />
                        <span className="text-gray-200">
                          {PAYMENT_METHOD_LABELS[b.payment_method] || b.payment_method}
                        </span>
                      </span>
                    </td>
                    <td className="py-1.5 pr-4 text-gray-400">
                      {b.card_type ? CARD_TYPE_LABELS[b.card_type] || b.card_type : '—'}
                    </td>
                    <td className="py-1.5 pr-4 text-right text-gray-400 tabular-nums">{b.payments}</td>
                    <td className="py-1.5 text-right text-gray-100 tabular-nums">{money(b.amount)}</td>
                  </tr>
                ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
