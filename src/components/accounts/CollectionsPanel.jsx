import React, { useCallback, useEffect, useState } from 'react';
import { DocumentTextIcon, PlusIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';
import Modal from './Modal';
import OperationStatusChip from './OperationStatusChip';
import InvoiceFormModal from './InvoiceFormModal';
import PaymentModal from './PaymentModal';
import VoidConfirmDialog from './VoidConfirmDialog';
import SendDocumentModal from './SendDocumentModal';
import { Button } from '../ui/Button';
import { LoadingSpinner, ErrorMessage } from '../ui/Layout';
import { getOperationDetail, getInvoicePdfUrl } from '../../services/accountsApi';
import { formatDay, formatMoney, formatUtcDateTime, firstName, visibleStatus, METHOD_LABELS } from './format';

/** "07/11/2026 · Ana", con la versión completa para lectores de pantalla. */
function Author({ name, at, verb }) {
  const when = formatUtcDateTime(at);
  const who = name || 'usuario desconocido';
  return (
    <span title={`${verb} el ${when} por ${who}`}>
      <span className="sr-only">{verb} el {when} por {who}</span>
      <span aria-hidden="true">{when.split(' ')[0]} · {firstName(name) || '—'}</span>
    </span>
  );
}

/** Marca de anulado: tachado + la palabra "Anulado" (no solo color). */
function VoidedNote({ record }) {
  return (
    <span className="block text-xs text-gray-400 mt-1">
      Anulado el {formatUtcDateTime(record.voided_at)} por {record.voided_by_name || 'usuario desconocido'}
    </span>
  );
}

const voidedRow = 'text-gray-500 line-through';

/**
 * Panel de cobros de una operación: facturas, pagos (con anulados) y el resumen
 * Facturado · Cancelado · Saldo. Abre encima los modales de factura, pago y
 * anulación; Esc en esos vuelve al panel (pila de Modal) y el foco al botón
 * que los abrió. onChanged(fila actualizada) para refrescar el listado.
 */
export default function CollectionsPanel({ operation, customers, onClose, onChanged, showToast }) {
  const open = Boolean(operation);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payInvoiceId, setPayInvoiceId] = useState(null); // factura elegida con "Pagar" en su fila
  const [voidTarget, setVoidTarget] = useState(null);
  const [sendingDoc, setSendingDoc] = useState(null);

  const openPayment = (invoiceId = null) => {
    setPayInvoiceId(invoiceId);
    setPaymentOpen(true);
  };
  const [openingPdfId, setOpeningPdfId] = useState(null);

  const load = useCallback(async () => {
    if (!operation) return;
    setLoading(true);
    try {
      const d = await getOperationDetail(operation.id);
      setDetail(d);
      setError(null);
      onChanged?.(d.operation);
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los cobros');
    } finally {
      setLoading(false);
    }
    // onChanged cambia en cada render del padre; solo interesa la operación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operation?.id]);

  useEffect(() => {
    if (open) {
      setDetail(null);
      setInvoiceOpen(false);
      setPaymentOpen(false);
      setVoidTarget(null);
      load();
    }
  }, [open, load]);

  const applyDetail = (d) => {
    setDetail(d);
    onChanged?.(d.operation);
  };

  const handleOpenPdf = async (invoice) => {
    // La pestaña se abre en el clic (sincrónico) para que el bloqueador de popups no la frene.
    const win = window.open('', '_blank');
    if (win) win.opener = null;
    setOpeningPdfId(invoice.id);
    try {
      const { url } = await getInvoicePdfUrl(invoice.id);
      if (win) win.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (err) {
      win?.close();
      showToast?.(err.message || 'No se pudo abrir el PDF', 'error');
    } finally {
      setOpeningPdfId(null);
    }
  };

  const op = detail?.operation || operation;
  const invoices = detail?.invoices || [];
  const payments = detail?.payments || [];
  const hasActiveInvoices = invoices.some((i) => !i.voided_at);
  const balance = op?.balance ?? 0;
  const paymentDisabledReason = !hasActiveInvoices
    ? 'Cargá una factura para poder registrar pagos.'
    : balance <= 0
      ? 'La operación no tiene saldo pendiente.'
      : null;

  const title = op ? `Facturas y pagos · ${op.customer_name}` : 'Facturas y pagos';

  let body;
  if (!detail && loading) {
    body = (
      <div className="flex justify-center py-10" role="status">
        <LoadingSpinner />
        <span className="sr-only">Cargando cobros…</span>
      </div>
    );
  } else if (!detail && error) {
    body = (
      <div className="space-y-3">
        <ErrorMessage message={error} />
        <Button variant="outline" size="sm" onClick={load}>Reintentar</Button>
      </div>
    );
  } else if (detail) {
    body = (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <OperationStatusChip status={visibleStatus(op)} />
          {op.next_due_date && <span className="text-sm text-gray-300">Próximo vencimiento: {formatDay(op.next_due_date)}</span>}
        </div>

        <dl className="grid grid-cols-3 gap-3 text-center">
          {[
            ['Facturado', op.invoiced_total],
            ['Cobrado', op.settled_total],
            ['Saldo', op.balance],
          ].map(([label, value]) => (
            <div key={label} className="rounded bg-gray-900/60 border border-gray-700 px-3 py-2">
              <dt className="text-xs uppercase tracking-wide text-gray-400">{label}</dt>
              <dd className={`text-lg font-semibold ${label === 'Saldo' ? 'text-white' : 'text-gray-200'}`}>{formatMoney(value)}</dd>
            </div>
          ))}
        </dl>

        {/* Facturas */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Facturas</h3>
            <Button size="sm" onClick={() => setInvoiceOpen(true)} className="inline-flex items-center gap-1">
              <PlusIcon className="w-4 h-4" aria-hidden="true" />
              Factura
            </Button>
          </div>
          {invoices.length === 0 ? (
            <p className="text-gray-300 text-sm">Todavía no hay facturas. Cargá la factura para empezar a cobrar.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Facturas de la operación</caption>
                <thead>
                  <tr className="text-left text-gray-300 border-b border-gray-700">
                    <th scope="col" className="py-2 pr-3">Nº</th>
                    <th scope="col" className="py-2 pr-3">Fecha</th>
                    <th scope="col" className="py-2 pr-3">Vence</th>
                    <th scope="col" className="py-2 pr-3 text-right">Monto</th>
                    <th scope="col" className="py-2 pr-3 text-right">Saldo</th>
                    <th scope="col" className="py-2 pr-3">Cargada por</th>
                    <th scope="col" className="py-2 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const voided = Boolean(inv.voided_at);
                    const opening = openingPdfId === inv.id;
                    return (
                      <tr key={inv.id} className="border-b border-gray-700/60 align-top">
                        <td className="py-2 pr-3">
                          <span className={voided ? voidedRow : 'font-medium'}>{inv.invoice_number}</span>
                          {inv.remito_number && <div className={`text-xs text-gray-400 ${voided ? voidedRow : ''}`}>Remito {inv.remito_number}</div>}
                          {voided && <VoidedNote record={inv} />}
                        </td>
                        <td className={`py-2 pr-3 whitespace-nowrap ${voided ? voidedRow : ''}`}>{formatDay(inv.invoice_date)}</td>
                        <td className={`py-2 pr-3 whitespace-nowrap ${voided ? voidedRow : ''}`}>{inv.due_date ? formatDay(inv.due_date) : '—'}</td>
                        <td className={`py-2 pr-3 text-right whitespace-nowrap ${voided ? voidedRow : ''}`}>{formatMoney(inv.amount)}</td>
                        <td className="py-2 pr-3 text-right whitespace-nowrap">
                          {voided ? '—' : inv.balance > 0 ? formatMoney(inv.balance) : <span className="text-gray-400">Pagada</span>}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap text-gray-300">
                          <Author name={inv.created_by_name} at={inv.created_at} verb="Cargada" />
                        </td>
                        <td className="py-2">
                          <div className="flex flex-wrap justify-end gap-2">
                            {!voided && inv.balance > 0 && (
                              <Button
                                size="sm"
                                onClick={() => openPayment(inv.id)}
                                aria-label={`Registrar un pago de la factura ${inv.invoice_number} (saldo ${formatMoney(inv.balance)})`}
                              >
                                Pagar
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenPdf(inv)}
                              disabled={opening}
                              aria-busy={opening}
                              aria-label={`Ver PDF de la factura ${inv.invoice_number} (abre en una pestaña nueva)`}
                              className="inline-flex items-center gap-1 focus-visible:ring-brand-400"
                            >
                              <DocumentTextIcon className="w-4 h-4" aria-hidden="true" />
                              {opening ? 'Abriendo…' : 'PDF'}
                            </Button>
                            {!voided && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  const o = detail?.operation || operation;
                                  setSendingDoc({
                                    document: 'factura',
                                    id: inv.id,
                                    number: inv.invoice_number,
                                    amount: inv.amount,
                                    customer: customers?.find((c) => c.id === o.customer_id) || null,
                                    customerName: o.customer_name,
                                  });
                                }}
                                aria-label={`Enviar la factura ${inv.invoice_number} por mail o WhatsApp`}
                                className="inline-flex items-center gap-1 focus-visible:ring-brand-400"
                              >
                                <PaperAirplaneIcon className="w-4 h-4" aria-hidden="true" />
                                Enviar
                              </Button>
                            )}
                            {!voided && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setVoidTarget({ type: 'invoice', record: inv })}
                                aria-label={`Anular la factura ${inv.invoice_number}`}
                              >
                                Anular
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
          )}
        </section>

        {/* Pagos */}
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Pagos</h3>
            <div className="flex items-center gap-2">
              {paymentDisabledReason && (
                <span id="payment-disabled-reason" className="text-xs text-gray-400">{paymentDisabledReason}</span>
              )}
              <Button
                size="sm"
                onClick={() => openPayment()}
                disabled={Boolean(paymentDisabledReason)}
                aria-describedby={paymentDisabledReason ? 'payment-disabled-reason' : undefined}
                className="inline-flex items-center gap-1"
              >
                <PlusIcon className="w-4 h-4" aria-hidden="true" />
                Pago
              </Button>
            </div>
          </div>
          {payments.length === 0 ? (
            <p className="text-gray-300 text-sm">Todavía no hay pagos.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Pagos de la operación</caption>
                <thead>
                  <tr className="text-left text-gray-300 border-b border-gray-700">
                    <th scope="col" className="py-2 pr-3">Fecha</th>
                    <th scope="col" className="py-2 pr-3">Factura</th>
                    <th scope="col" className="py-2 pr-3">Medio</th>
                    <th scope="col" className="py-2 pr-3 text-right">Importe</th>
                    <th scope="col" className="py-2 pr-3">Cargado por</th>
                    <th scope="col" className="py-2 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const voided = Boolean(p.voided_at);
                    const cls = voided ? voidedRow : '';
                    return (
                      <tr key={p.id} className="border-b border-gray-700/60 align-top">
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <span className={cls}>{formatDay(p.payment_date)}</span>
                          {voided && <VoidedNote record={p} />}
                        </td>
                        <td className={`py-2 pr-3 whitespace-nowrap ${cls}`}>Nº {p.invoice_number}{p.remito_number && <div className="text-xs text-gray-400">Remito {p.remito_number}</div>}</td>
                        <td className={`py-2 pr-3 ${cls}`}>{METHOD_LABELS[p.method] || p.method}</td>
                        <td className={`py-2 pr-3 text-right whitespace-nowrap ${cls}`}>
                          <span className={voided ? '' : 'font-medium'}>{formatMoney(p.amount_settled)}</span>
                          {p.method === 'efectivo' && Number(p.discount_amount) > 0 && (
                            <span className="block text-xs text-gray-400 mt-0.5">
                              Efectivo {formatMoney(p.cash_amount)} · desc. {formatMoney(p.discount_amount)} ({p.discount_pct}%)
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap text-gray-300">
                          <Author name={p.created_by_name} at={p.created_at} verb="Cargado" />
                        </td>
                        <td className="py-2 text-right">
                          {!voided && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setVoidTarget({ type: 'payment', record: p })}
                              aria-label={`Anular el pago de ${formatMoney(p.amount_settled)} del ${formatDay(p.payment_date).slice(0, 5)}`}
                            >
                              Anular
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {error && (
          <div role="alert" className="space-y-2">
            <ErrorMessage message={error} />
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <Modal open={open} onClose={onClose} title={title} size="wide">
        {body}
      </Modal>

      <InvoiceFormModal
        open={invoiceOpen}
        mode="attach"
        operation={op}
        customers={customers}
        onClose={() => setInvoiceOpen(false)}
        onSaved={(d) => {
          setInvoiceOpen(false);
          applyDetail(d);
          showToast?.('Factura cargada.');
        }}
      />

      <PaymentModal
        open={paymentOpen}
        operation={op}
        invoices={detail?.invoices}
        invoiceId={payInvoiceId}
        defaultDiscountPct={detail?.defaults?.cash_discount_pct ?? 10}
        onClose={() => setPaymentOpen(false)}
        onConflict={load}
        onSaved={(d) => {
          setPaymentOpen(false);
          applyDetail(d);
          showToast?.(d.operation.status === 'pagada' ? 'Operación pagada.' : 'Pago registrado.');
        }}
      />

      <VoidConfirmDialog
        target={voidTarget}
        onClose={() => setVoidTarget(null)}
        onVoided={(d) => {
          const what = voidTarget?.type === 'payment' ? 'Pago anulado.' : 'Factura anulada.';
          setVoidTarget(null);
          applyDetail(d);
          showToast?.(what);
        }}
      />

      <SendDocumentModal
        doc={sendingDoc}
        onClose={() => setSendingDoc(null)}
        onSent={(text) => {
          setSendingDoc(null);
          showToast?.(text);
        }}
      />
    </>
  );
}
