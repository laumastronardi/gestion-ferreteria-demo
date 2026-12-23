// El IVA del período, según los comprobantes de ARCA.
import React from 'react';
import { Link } from 'react-router-dom';
import Panel from './Panel';
import { formatARS, formatDay } from './format';
import { monthName, wholeMonth } from './periods';
import { useArcaIva } from '../../hooks/useArcaIva';
import { formatDateDisplay } from '../../utils/dateTime';

export default function IvaCard({ range, today }) {
  const { iva, failed } = useArcaIva(range);
  const month = wholeMonth(range);
  return (
    <Panel title={month ? `IVA de ${monthName(month, today)}` : 'IVA del período'} subtitle={iva && describeSync(iva, today)}>
      <div className="mt-3 text-[15px] tabular-nums">
        {failed && <p role="alert" className="text-sm text-gray-300">No se pudo calcular el IVA. Probá de nuevo en un rato.</p>}
        {!failed && !iva && <p role="status" className="text-sm text-gray-300">Calculando el IVA…</p>}
        {iva && <IvaDetail iva={iva} />}
      </div>
    </Panel>
  );
}

function describeSync({ sincronizadoHasta }, today) {
  if (!sincronizadoHasta) return null;
  const sameYear = sincronizadoHasta.slice(0, 4) === today.slice(0, 4);
  return `Según los comprobantes de ARCA, sincronizados hasta el ${sameYear ? formatDay(sincronizadoHasta) : formatDateDisplay(sincronizadoHasta)}.`;
}

function IvaDetail({ iva: { ventas, compras, saldo, sincronizadoHasta, faltaAntesDe } }) {
  if (saldo == null) {
    return (
      <>
        <p>{sincronizadoHasta ? 'No hay comprobantes de ARCA en este período.' : 'Todavía no se sincronizó ningún comprobante de ARCA.'}</p>
        <Link to="/arca-sync" className="inline-flex items-center min-h-[44px] text-sm text-brand-300 hover:underline">Ver la sincronización</Link>
      </>
    );
  }

  return (
    <>
      <dl className="space-y-3">
        <Row label="IVA de lo que vendiste">{ventas == null ? 'Sin comprobantes' : formatARS(ventas)}</Row>
        <Row label="IVA de lo que compraste">{compras == null ? 'Sin comprobantes' : formatARS(-compras)}</Row>
        <div className="flex items-baseline justify-between gap-3 pt-3 border-t border-gray-600">
          <dt className="font-semibold">{saldo >= 0 ? 'A pagar' : 'A favor'}</dt>
          <dd className={`text-xl md:text-2xl font-bold ${saldo >= 0 ? '' : 'text-emerald-400'}`}>{formatARS(Math.abs(saldo))}</dd>
        </div>
      </dl>
      {faltaAntesDe && <p className="mt-3 text-sm text-gray-300">Antes del {faltaAntesDe} pueden faltar comprobantes: ese IVA puede estar incompleto.</p>}
    </>
  );
}

const Row = ({ label, children }) => (
  <div className="flex justify-between gap-3"><dt className="text-gray-300">{label}</dt><dd>{children}</dd></div>
);
