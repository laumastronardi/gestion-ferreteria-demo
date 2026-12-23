// ¿Qué tengo que pagar? Las facturas según cuándo vencen, sin importar el período elegido arriba, y el IVA de ese
// período. Los totales de las facturas no van acá: ya están en la tarjeta de Deuda.
import React from 'react';
import { Link } from 'react-router-dom';
import IvaCard from './IvaCard';
import Panel from './Panel';
import { formatARS, formatDay } from './format';

const MAX_OVERDUE = 8;
const DAY_MS = 24 * 60 * 60 * 1000;

function describeDue({ status, daysOverdue, dueDate }) {
  if (status === 'overdue') return daysOverdue === 1 ? 'ayer' : `hace ${daysOverdue} días`;
  const days = Math.ceil((dueDate.getTime() - Date.now()) / DAY_MS);
  if (days <= 0) return 'hoy';
  return days === 1 ? 'mañana' : `en ${days} días`;
}

export default function PagarTab({ data: { pending, profit, today } }) {
  return (
    <div className="grid lg:grid-cols-2 gap-2.5 md:gap-4 items-start">
      <div className="grid gap-2.5 md:gap-4">
        <InvoiceList title="Vencidas" group={pending.overdue} max={MAX_OVERDUE} empty="No hay facturas vencidas." />
        <InvoiceList title="Vencen en los próximos 7 días" group={pending.dueSoon} empty="No vence nada en los próximos 7 días." />
      </div>
      <div className="grid gap-2.5 md:gap-4">
        <InvoiceList title="Las que siguen" group={pending.future} empty="No hay más facturas para pagar." />
        <IvaCard range={profit.chosenRange} today={today} />
      </div>
    </div>
  );
}

function InvoiceList({ title, group, empty, max = group.items.length }) {
  const shown = group.items.slice(0, max);
  const hidden = group.count - shown.length;
  return (
    <Panel title={title}>
      {!shown.length ? <p className="mt-2 text-sm text-gray-300">{empty}</p> : (
        <ul className="mt-2 text-[15px] tabular-nums">
          {shown.map((inv) => <InvoiceRow key={inv.id} invoice={inv} />)}
        </ul>
      )}
      {hidden > 0 && (
        <Link to="/supplier-invoices" className="inline-flex items-center min-h-[44px] text-sm text-brand-300 hover:underline">
          {hidden === 1 ? 'Ver la otra' : `Ver las otras ${hidden}`} en Facturas
        </Link>
      )}
    </Panel>
  );
}

function InvoiceRow({ invoice }) {
  const { supplierName, invoiceNumber, amount, dueDate, status } = invoice;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_6.5rem_8rem] items-center gap-x-3 py-2.5 border-t border-gray-700">
      <div className="min-w-0">
        <div className="font-medium break-words">{supplierName}</div>
        {invoiceNumber && <div className="hidden md:block text-[13px] text-gray-300">N° {invoiceNumber}</div>}
      </div>
      <div className="row-start-2 md:row-start-1 md:col-start-2 text-[13px]">
        {dueDate ? (
          <>
            <span className="md:block md:text-sm">{formatDay(dueDate)}<span className="md:hidden">, </span></span>
            <span className={status === 'overdue' ? 'text-red-400' : 'text-gray-300'}>{describeDue(invoice)}</span>
          </>
        ) : <span className="text-gray-300">Sin vencimiento</span>}
      </div>
      <div className="col-start-2 md:col-start-3 row-start-1 row-span-2 md:row-span-1 text-right font-semibold">{formatARS(amount)}</div>
    </li>
  );
}
