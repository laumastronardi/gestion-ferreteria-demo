// Las cuatro tarjetas de arriba de Análisis. Verde y rojo se usan solo para bueno y malo.
import React from 'react';
import { formatARS, formatPct } from './format';
import { describeRange, monthKey, wholeMonth } from './periods';

const GOOD = 'text-emerald-400';
const BAD = 'text-red-400';
const tone = (amount) => (amount >= 0 ? GOOD : BAD);

// Un período terminado y sin ventas (fechas futuras, o de antes de cargarlas) no es una pérdida: es que no hay datos.
// En uno en curso sí se muestra: el primer día del mes todavía puede no haber ventas.
const isEmpty = ({ ventas, ventasNecesarias, inProgress }) => !ventas && !(inProgress && ventasNecesarias);
const NO_DATA = { value: 'Sin datos', valueClass: 'text-gray-300', detail: 'Sin ventas cargadas no se puede calcular.' };

function SummaryCard({ label, badge, value, valueClass = '', detail, children }) {
  return (
    <div className="bg-gray-800 text-gray-50 rounded-xl p-3 md:p-5 flex flex-col gap-1 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-[13px] md:text-sm text-gray-300">
        <span>{label}</span>
        {badge && <span className="text-xs px-2 border border-gray-500 rounded-full">{badge}</span>}
      </div>
      <div className={`text-xl md:text-3xl font-bold leading-tight tracking-tight ${valueClass}`}>{value}</div>
      <div className="text-xs md:text-[13px] text-gray-300">{detail}</div>
      {children && <div className="mt-auto pt-2 md:pt-3 text-xs md:text-[13px] text-gray-300">{children}</div>}
    </div>
  );
}

function SalesCard({ profit, projection, today }) {
  const { ventas, previous, inProgress, range } = profit;
  const label = inProgress ? 'Ventas hasta hoy' : 'Ventas';
  if (!ventas) {
    return <SummaryCard label={label} value="Sin ventas" valueClass="text-gray-300" detail="No hay ventas cargadas en el período elegido." />;
  }

  // La proyección es del mes en curso: en otro período no viene al caso.
  const showProjection = projection && wholeMonth(range) === monthKey(today);
  return (
    <SummaryCard label={label} value={formatARS(ventas)} detail={previous && <SalesChange current={ventas} previous={previous} today={today} />}>
      {showProjection && <>A este ritmo, el mes cierra en <strong className="text-gray-50">{formatARS(projection.projected)}</strong></>}
    </SummaryCard>
  );
}

function SalesChange({ current, previous, today }) {
  const pct = Math.round(((current - previous.ventas) / previous.ventas) * 100);
  const period = describeRange(previous.range, today);
  if (!pct) return `Casi igual que ${period}`;
  return <span className={tone(pct)}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%{pct > 0 ? ' más' : ' menos'} que {period}</span>;
}

function ResultCard({ profit, incomplete, failed, today }) {
  const { resultado, resultadoConCompras, margenPct, previous, inProgress, hasEstimates, monthsWithoutLabor } = profit;
  const label = inProgress ? 'Resultado hasta hoy' : 'Resultado';
  if (incomplete) {
    const reason = failed.length
      ? 'Hay datos que no se pudieron cargar.'
      : `No hay sueldos cargados en ${monthsWithoutLabor.join(', ')}: no se puede saber si ganaste o perdiste.`;
    return <SummaryCard label={label} value="Incompleto" valueClass="text-gray-300" detail={reason} />;
  }

  if (isEmpty(profit)) return <SummaryCard label={label} {...NO_DATA} />;

  const change = previous?.resultado != null ? resultado - previous.resultado : null;
  return (
    <SummaryCard
      label={label}
      badge={hasEstimates && 'Estimado'}
      value={formatARS(resultado)}
      valueClass={tone(resultado)}
      detail={`${resultado >= 0 ? 'Ganancia' : 'Pérdida'}${margenPct == null ? '' : `, con un margen de ${formatPct(margenPct)}`}`}
    >
      {change != null && (
        <div className={tone(change)}>
          {change >= 0 ? '▲' : '▼'} {formatARS(Math.abs(change))} {change >= 0 ? 'más' : 'menos'} que {describeRange(previous.range, today)}
        </div>
      )}
      Si restás las compras: <strong className={tone(resultadoConCompras)}>{formatARS(resultadoConCompras)}</strong>
    </SummaryCard>
  );
}

function BreakEvenCard({ profit, incomplete }) {
  const { ventas, ventasNecesarias, diferenciaEquilibrio, inProgress } = profit;
  const label = 'Para cubrir los costos';
  if (incomplete) {
    return <SummaryCard label={label} value="Incompleto" valueClass="text-gray-300" detail="Faltan costos para calcularlo." />;
  }

  if (isEmpty(profit)) return <SummaryCard label={label} {...NO_DATA} />;

  const reached = diferenciaEquilibrio >= 0;
  if (reached) {
    return (
      <SummaryCard
        label={label}
        value={formatARS(diferenciaEquilibrio)}
        valueClass={GOOD}
        detail={inProgress ? 'de más: ya los cubriste' : 'de más: los cubriste'}
      >
        {/* La raya marca hasta dónde había que llegar. */}
        <div aria-hidden="true" className="relative h-2 rounded bg-emerald-400 mb-2 hidden md:block">
          <span className="absolute -top-1 h-4 w-0.5 bg-gray-50" style={{ left: `${ventas ? (ventasNecesarias / ventas) * 100 : 0}%` }} />
        </div>
        Tenías que vender {formatARS(ventasNecesarias)}
      </SummaryCard>
    );
  }

  const pct = Math.floor((ventas / ventasNecesarias) * 100);
  return (
    <SummaryCard
      label={label}
      value={formatARS(-diferenciaEquilibrio)}
      valueClass={inProgress ? '' : BAD}
      detail={inProgress ? 'es lo que falta vender' : 'es lo que faltó vender'}
    >
      <div aria-hidden="true" className="h-2 rounded bg-gray-600 mb-2 hidden md:block">
        <div className="h-2 rounded bg-blue-400" style={{ width: `${pct}%` }} />
      </div>
      {inProgress ? 'Vas por el' : 'Llegaste al'} {pct}% de {formatARS(ventasNecesarias)}
    </SummaryCard>
  );
}

function DebtCard({ pending: { overdue, dueSoon } }) {
  return (
    <SummaryCard
      label="Deuda vencida"
      value={overdue.count ? formatARS(overdue.amount) : 'Al día'}
      valueClass={overdue.count ? BAD : GOOD}
      detail={overdue.count ? `${overdue.count} factura${overdue.count === 1 ? '' : 's'}` : 'No hay facturas vencidas'}
    >
      {dueSoon.count
        ? <>Vence en los próximos 7 días: <strong className="text-gray-50">{formatARS(dueSoon.amount)}</strong></>
        : 'No vence nada en los próximos 7 días'}
    </SummaryCard>
  );
}

export default function SummaryCards({ data, incomplete }) {
  const { profit, projection, pending, failed, today } = data;
  return (
    <section aria-label="Resumen del período" className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 md:gap-4">
      <SalesCard profit={profit} projection={projection} today={today} />
      <ResultCard profit={profit} incomplete={incomplete} failed={failed} today={today} />
      <BreakEvenCard profit={profit} incomplete={incomplete} />
      <DebtCard pending={pending} />
    </section>
  );
}
