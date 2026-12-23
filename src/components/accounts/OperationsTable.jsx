import React from 'react';
import { DocumentTextIcon, CheckCircleIcon, BanknotesIcon, ReceiptPercentIcon, EyeIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { LoadingSpinner, ErrorMessage } from '../ui/Layout';
import OperationStatusChip from './OperationStatusChip';
import { inputClass } from './fields';
import {
  STATUS_LABELS,
  FILTER_STATUSES,
  WITH_BALANCE_FILTER,
  WITH_BALANCE_LABEL,
  canCollect,
  visibleStatus,
  formatDay,
  formatMoney,
  formatUtcDateTime,
  firstName,
} from './format';


/** Operaciones con detalle (facturas y pagos): aprobadas en adelante. */
const WITH_DETAIL = ['aprobada', 'facturada', 'pagada'];

function Approval({ op }) {
  if (op.status !== 'aprobada' || !op.approved_at) return null;
  const when = formatUtcDateTime(op.approved_at);
  const day = when.split(' ')[0];
  const who = op.approved_by_name || 'usuario desconocido';
  return (
    <span className="block text-xs text-gray-400 mt-1" title={`Aprobado el ${when} por ${who}`}>
      <span className="sr-only">Aprobado el {when} por {who}</span>
      <span aria-hidden="true">{day} · {firstName(op.approved_by_name) || '—'}</span>
    </span>
  );
}

export default function OperationsTable({
  operations,
  customers,
  filters,
  onFiltersChange,
  loading,
  error,
  onRetry,
  onNew,
  onApprove,
  onOpenPdf,
  openingPdfId,
  onSend,
  onOpenCollections,
  onInvoice,
  onCollect,
  summary,
}) {
  const hasFilters = Boolean(filters.status || filters.customerId);

  const filtersBar = (
    <div className="flex flex-wrap gap-4 items-end">
      <div>
        <label htmlFor="ops-filter-status" className="block text-sm font-semibold mb-1">Estado</label>
        <select
          id="ops-filter-status"
          value={filters.status}
          onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
          className={`${inputClass} min-w-[10rem]`}
        >
          <option value="">Todos</option>
          <option value={WITH_BALANCE_FILTER}>{WITH_BALANCE_LABEL}</option>
          {FILTER_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="ops-filter-customer" className="block text-sm font-semibold mb-1">Cliente</label>
        <select
          id="ops-filter-customer"
          value={filters.customerId}
          onChange={(e) => onFiltersChange({ ...filters, customerId: e.target.value })}
          className={`${inputClass} min-w-[12rem]`}
        >
          <option value="">Todos</option>
          {customers.map((c) => (
            <option key={c.id} value={String(c.id)}>{c.name}</option>
          ))}
        </select>
      </div>
      {hasFilters && (
        <Button variant="outline" size="sm" onClick={() => onFiltersChange({ status: '', customerId: '' })}>
          Limpiar filtros
        </Button>
      )}
    </div>
  );

  let body;
  if (loading) {
    body = (
      <div className="flex justify-center py-10" role="status">
        <LoadingSpinner />
        <span className="sr-only">Cargando operaciones…</span>
      </div>
    );
  } else if (error) {
    body = (
      <div className="space-y-3">
        <ErrorMessage message={error} />
        <Button variant="outline" size="sm" onClick={onRetry}>Reintentar</Button>
      </div>
    );
  } else if (operations.length === 0) {
    body = hasFilters ? (
      <p className="text-gray-300 py-8 text-center" role="status">Ninguna operación coincide con los filtros.</p>
    ) : (
      <div className="text-center py-10 space-y-3">
        <p className="text-gray-300">Todavía no hay operaciones cargadas.</p>
        <Button onClick={onNew}>+ Nuevo presupuesto</Button>
      </div>
    );
  } else {
    body = (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Operaciones, de la más reciente a la más antigua</caption>
          <thead>
            <tr className="text-left text-gray-300 border-b border-gray-700">
              <th scope="col" className="py-2 pr-4">Fecha</th>
              <th scope="col" className="py-2 pr-4">Cliente</th>
              <th scope="col" className="py-2 pr-4">Nº</th>
              <th scope="col" className="py-2 pr-4 text-right">Total</th>
              <th scope="col" className="py-2 pr-4 text-right">Saldo</th>
              <th scope="col" className="py-2 pr-4">Vence</th>
              <th scope="col" className="py-2 pr-4">Estado</th>
              <th scope="col" className="py-2">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {operations.map((op) => {
              const opening = openingPdfId === op.version_id;
              const fromInvoice = op.origin === 'factura';
              const hasInvoices = op.active_invoice_count > 0;
              return (
                <tr key={op.id} className="border-b border-gray-700/60 align-top">
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {formatDay(op.display_date || op.budget_date)}
                    {fromInvoice && <span className="block text-xs text-gray-400 mt-1">Factura</span>}
                  </td>
                  <td className="py-2 pr-4 font-medium">{op.customer_name}</td>
                  <td className="py-2 pr-4">{op.budget_number || '—'}</td>
                  <td className="py-2 pr-4 text-right whitespace-nowrap">{formatMoney(op.total_amount)}</td>
                  <td className="py-2 pr-4 text-right whitespace-nowrap">
                    {hasInvoices ? (
                      <>
                        <span className="font-medium">{formatMoney(op.balance)}</span>
                        <span className="block text-xs text-gray-400 mt-1">de {formatMoney(op.invoiced_total)}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">{op.next_due_date ? formatDay(op.next_due_date) : '—'}</td>
                  <td className="py-2 pr-4">
                    <OperationStatusChip status={visibleStatus(op)} />
                    <Approval op={op} />
                  </td>
                  <td className="py-2">
                    {/* Una acción principal según el estado (el próximo paso), después las secundarias. */}
                    <div className="flex flex-wrap gap-2">
                      {op.status === 'pendiente' && (
                        <Button
                          variant="success"
                          size="sm"
                          onClick={() => onApprove(op)}
                          aria-label={`Aprobar el presupuesto de ${op.customer_name}`}
                          className="inline-flex items-center gap-1"
                        >
                          <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                          Aprobar
                        </Button>
                      )}
                      {op.status === 'aprobada' && !hasInvoices && onInvoice && (
                        <Button
                          size="sm"
                          onClick={() => onInvoice(op)}
                          aria-label={`Cargar la factura del presupuesto de ${op.customer_name}`}
                          className="inline-flex items-center gap-1"
                        >
                          <ReceiptPercentIcon className="w-4 h-4" aria-hidden="true" />
                          Facturar
                        </Button>
                      )}
                      {canCollect(op) && onCollect && (
                        <Button
                          size="sm"
                          onClick={() => onCollect(op)}
                          aria-label={`Registrar un pago de ${op.customer_name} (saldo ${formatMoney(op.balance)})`}
                          className="inline-flex items-center gap-1"
                        >
                          <BanknotesIcon className="w-4 h-4" aria-hidden="true" />
                          Cobrar
                        </Button>
                      )}
                      {op.version_id && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenPdf(op)}
                          disabled={opening}
                          aria-busy={opening}
                          aria-label={`Ver PDF del presupuesto de ${op.customer_name} (abre en una pestaña nueva)`}
                          className="inline-flex items-center gap-1 focus-visible:ring-brand-400"
                        >
                          <DocumentTextIcon className="w-4 h-4" aria-hidden="true" />
                          {opening ? 'Abriendo…' : 'PDF'}
                        </Button>
                      )}
                      {op.version_id && onSend && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onSend(op)}
                          aria-label={`Enviar el presupuesto a ${op.customer_name} por mail o WhatsApp`}
                          className="inline-flex items-center gap-1 focus-visible:ring-brand-400"
                        >
                          <PaperAirplaneIcon className="w-4 h-4" aria-hidden="true" />
                          Enviar
                        </Button>
                      )}
                      {WITH_DETAIL.includes(op.status) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenCollections(op)}
                          aria-label={`Detalle de facturas y pagos de la operación de ${op.customer_name}`}
                          className="inline-flex items-center gap-1 focus-visible:ring-brand-400"
                        >
                          <EyeIcon className="w-4 h-4" aria-hidden="true" />
                          Detalle
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {summary}
      {filtersBar}
      {body}
    </div>
  );
}
