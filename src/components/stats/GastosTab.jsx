// ¿En qué se me va la plata? Proveedores, sueldos y gastos fijos juntos, de mayor a menor.
import React from 'react';
import Panel from './Panel';
import { formatARS } from './format';

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,4fr)_minmax(0,5fr)_3.5rem_9rem] gap-x-4';

export default function GastosTab({ data: { expenseRanking, profit, failed } }) {
  const hasRest = expenseRanking.some((r) => r.isRest);
  const max = Math.max(...expenseRanking.map((r) => r.amount));
  // Sin los sueldos, el ranking parece completo y no lo está.
  const missingLabor = !failed.length && profit.monthsWithoutLabor.length > 0;

  return (
    <Panel
      title={hasRest ? 'Los 10 gastos más grandes' : 'Todos los gastos'}
      subtitle="Compras a proveedores, sueldos y gastos fijos, de mayor a menor."
    >
      {!expenseRanking.length ? (
        <p className="mt-3 text-gray-300">No hay gastos cargados en el período elegido.</p>
      ) : (
        <>
          <div aria-hidden="true" className={`${COLUMNS} hidden md:grid mt-3 py-2 text-[13px] text-gray-300`}>
            <span>En qué</span><span>Parte del total</span><span className="text-right">%</span><span className="text-right">Importe</span>
          </div>
          <ul className="mt-2 md:mt-0 tabular-nums text-sm md:text-[15px]">
            {expenseRanking.map((r) => (
              <li key={r.key} className={`${COLUMNS} items-center gap-y-1.5 py-2.5 border-t border-gray-700`}>
                <span className={r.isRest ? 'text-gray-300' : 'font-medium'}>
                  {r.label}{r.estimated && <span className="text-[13px] font-normal text-gray-300"> (estimado)</span>}
                </span>
                <div className="order-last md:order-none col-span-2 md:col-span-1">
                  <div className={`h-2 md:h-3 rounded-sm ${r.isRest ? 'bg-gray-500' : 'bg-blue-400'}`} style={{ width: `${(r.amount / max) * 100}%` }} />
                </div>
                <span className="hidden md:block text-right text-gray-300">{Math.round(r.pct)}%</span>
                <span className="text-right font-semibold">
                  {formatARS(r.amount)}<span className="md:hidden font-normal text-gray-300"> · {Math.round(r.pct)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {missingLabor && (
        <p className="text-sm text-gray-300 mt-3">No incluye los sueldos de {profit.monthsWithoutLabor.join(', ')}: no hay recibos cargados.</p>
      )}
    </Panel>
  );
}
