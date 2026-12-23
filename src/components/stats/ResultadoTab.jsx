// ¿Gano plata? Ventas y resultado mes a mes. No va por día: los sueldos, el alquiler y las compras grandes caen en un
// día cualquiera y harían ver pérdidas que no son. Van en dos gráficos, cada uno con su escala: al lado de las ventas,
// las barras del resultado casi no se ven.
import React from 'react';
import Panel from './Panel';
import { formatMillions } from './format';
import { monthName } from './periods';
import { MONTHS } from '../../constants';

const SALES_HEIGHT = 146;
const RESULT_HEIGHT = 72;

const shortName = (key) => MONTHS[Number(key.slice(5)) - 1].slice(0, 3);
const salesColor = (month) => (month.inProgress ? 'bg-blue-400/50' : 'bg-blue-400');
const resultTone = (resultado) => (resultado >= 0 ? 'text-emerald-400' : 'text-red-400');

const resultColor = (month) => {
  if (month.resultado < 0) return month.estimated ? 'bg-red-400/50' : 'bg-red-400';
  return month.estimated ? 'bg-emerald-400/50' : 'bg-emerald-400';
};

export default function ResultadoTab({ data }) {
  const { failed, today } = data;
  // Si faltó cargar algún costo, el resultado de todos los meses saldría mejor de lo que es.
  const history = failed.length ? data.history.map((m) => ({ ...m, resultado: null, estimated: false })) : data.history;
  if (!history.length) return <Panel title="Ventas y resultado, mes a mes"><p className="mt-3 text-gray-300">Todavía no hay ventas cargadas.</p></Panel>;

  const names = (months) => months.map((m) => monthName(m.key, today)).join(', ');
  const withoutResult = history.filter((m) => m.resultado == null);
  const estimated = history.filter((m) => m.estimated);
  return (
    <Panel
      title="Ventas y resultado, mes a mes"
      subtitle="Últimos 12 meses, en millones de pesos. No cambia con el período elegido arriba."
    >
      <MonthBars history={history} />
      <MonthTable history={history} />
      {estimated.length > 0 && (
        <p className="text-sm text-gray-300 mt-3">
          Resultado estimado en {names(estimated)}: puede faltar cargar sueldos o gastos fijos.
        </p>
      )}
      {withoutResult.length > 0 && (
        <p className="text-sm text-gray-300 mt-3">
          {failed.length ? 'Sin resultado: hay costos que no se pudieron cargar.' : `Sin resultado en ${names(withoutResult)}: faltan los sueldos.`}
        </p>
      )}
    </Panel>
  );
}

// En la compu. Los lectores de pantalla usan la tabla de abajo.
function MonthBars({ history }) {
  const maxSales = Math.max(...history.map((m) => m.ventas), 1);
  const results = history.map((m) => m.resultado || 0);
  const maxResult = Math.max(...results.map(Math.abs), 1);
  const height = (amount) => Math.round((Math.abs(amount) / maxResult) * RESULT_HEIGHT);
  // Las pérdidas van para abajo: se reserva el lugar solo si hay alguna.
  const lossHeight = Math.min(...results) < 0 ? height(Math.min(...results)) + 24 : 8;

  return (
    <div aria-hidden="true" className="hidden md:block mt-5 text-[13px] tabular-nums">
      <div className="text-sm font-semibold">Ventas</div>
      <div className="grid grid-cols-12 gap-3 items-end mt-2 border-b border-gray-600">
        {history.map((m) => (
          <div key={m.key} className="flex flex-col items-center gap-1">
            <span>{formatMillions(m.ventas)}</span>
            <div className={`w-full rounded-t ${salesColor(m)}`} style={{ height: Math.round((m.ventas / maxSales) * SALES_HEIGHT) }} />
          </div>
        ))}
      </div>

      <div className="text-sm font-semibold mt-5">Resultado</div>
      <div className="grid grid-cols-12 gap-3 mt-2">
        {history.map((m) => (
          <div key={m.key} className="flex flex-col items-center text-center">
            <div className="w-full flex flex-col justify-end items-center gap-1 border-b border-gray-600" style={{ height: RESULT_HEIGHT + 28 }}>
              {m.resultado == null && <span className="text-gray-300">s/d</span>}
              {m.resultado >= 0 && m.resultado != null && (
                <>
                  <span className="text-emerald-400">{formatMillions(m.resultado)}</span>
                  <div className={`w-full rounded-t ${resultColor(m)}`} style={{ height: height(m.resultado) }} />
                </>
              )}
            </div>
            <div className="w-full flex flex-col items-center gap-0.5" style={{ height: lossHeight }}>
              {m.resultado < 0 && (
                <>
                  <div className={`w-full rounded-b ${resultColor(m)}`} style={{ height: height(m.resultado) }} />
                  <span className="text-red-400">{formatMillions(m.resultado)}</span>
                </>
              )}
            </div>
            <span className="text-gray-300">{shortName(m.key)}</span>
            {m.inProgress && <span className="text-xs text-gray-300">en curso</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

// En el celular, un renglón por mes y el más nuevo arriba: 12 columnas no entran.
function MonthTable({ history }) {
  const maxSales = Math.max(...history.map((m) => m.ventas), 1);
  return (
    <div className="md:sr-only">
      <table className="w-full mt-2 text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-gray-300">
            <th scope="col" className="w-20 py-1 text-left font-normal">Mes</th>
            <th scope="col" className="py-1 text-left font-normal">Ventas</th>
            <th scope="col" className="w-16 py-1 text-right font-normal">Resultado</th>
          </tr>
        </thead>
        <tbody>
          {[...history].reverse().map((m) => (
            <tr key={m.key}>
              <th scope="row" className="py-1.5 text-left font-normal text-gray-300">
                {shortName(m.key)} {m.inProgress ? <span className="text-xs">en curso</span> : <span className="sr-only">{m.key.slice(0, 4)}</span>}
              </th>
              <td className="py-1.5">
                <div className="flex items-center gap-2">
                  <div className={`h-3.5 rounded-sm ${salesColor(m)}`} style={{ width: `${(m.ventas / maxSales) * 75}%` }} />
                  {formatMillions(m.ventas)}
                </div>
              </td>
              <td className={`py-1.5 text-right font-semibold ${m.resultado == null ? 'text-gray-300' : resultTone(m.resultado)}`}>
                {m.resultado == null ? 's/d' : formatMillions(m.resultado)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
