import React from 'react';
import { formatMoney, WITH_BALANCE_FILTER } from './format';

const TILES = [
  { key: 'receivable', filter: WITH_BALANCE_FILTER, label: 'Por cobrar', tone: 'text-gray-100', ring: 'border-brand-400' },
  { key: 'overdue', filter: 'vencida', label: 'Vencido', tone: 'text-red-300', ring: 'border-red-400' },
  { key: 'due_soon', filter: 'por_vencer', label: 'Por vencer', tone: 'text-amber-300', ring: 'border-amber-400' },
];

const plural = (n) => `${n} ${n === 1 ? 'operación' : 'operaciones'}`;

/**
 * Totales para cobrar arriba del listado. Cada total es un botón que aplica el
 * filtro correspondiente (aria-pressed indica cuál está activo; otro clic lo quita).
 * Con un cliente filtrado muestra solo sus cifras.
 */
export default function CollectionsSummary({ summary, customerId, activeStatus, onSelect }) {
  if (!summary) return null;
  const figures = customerId
    ? summary.by_customer.find((c) => String(c.customer_id) === String(customerId))
    : summary.totals;
  const value = (key) => figures?.[key] || { amount: 0, count: 0 };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="group" aria-label="Resumen de cobros">
      {TILES.map((t) => {
        const { amount, count } = value(t.key);
        const pressed = activeStatus === t.filter;
        return (
          <button
            key={t.key}
            type="button"
            aria-pressed={pressed}
            onClick={() => onSelect(pressed ? '' : t.filter)}
            className={`text-left rounded border px-4 py-3 bg-gray-900/60 hover:bg-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
              pressed ? t.ring : 'border-gray-700'
            }`}
          >
            <span className="block text-xs uppercase tracking-wide text-gray-400">{t.label}</span>
            <span className={`block text-xl font-semibold ${count ? t.tone : 'text-gray-400'}`}>{formatMoney(amount)}</span>
            <span className="block text-xs text-gray-400">
              {plural(count)}
              {pressed ? ' · filtrando' : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}
