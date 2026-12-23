import React, { useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import { Field, inputClass } from './fields';
import { Button } from '../ui/Button';
import { ErrorMessage, LoadingSpinner } from '../ui/Layout';
import { registerPayment, getOperationDetail } from '../../services/accountsApi';
import { todayYmd, formatMoney, formatDay, toCents, cashSplitCents, parseAmountInput, METHOD_LABELS } from './format';

const fromCents = (c) => c / 100;

/** Orden de cobro: primero la que vence antes (las sin vencimiento al final), después la más vieja. */
function byDueOrder(a, b) {
  const da = a.due_date || null;
  const db = b.due_date || null;
  if (da !== db) {
    if (da == null) return 1;
    if (db == null) return -1;
    return da < db ? -1 : 1;
  }
  if (a.invoice_date !== b.invoice_date) return a.invoice_date < b.invoice_date ? -1 : 1;
  return a.id - b.id;
}

function invoiceLabel(inv) {
  const due = inv.due_date ? ` · vence ${formatDay(inv.due_date)}` : '';
  const remito = inv.remito_number ? ` (remito ${inv.remito_number})` : '';
  return `Factura Nº ${inv.invoice_number}${remito}${due} · saldo ${formatMoney(inv.balance)}`;
}

/**
 * Registro del pago de una factura de `operation`. Cada pago se asocia a una
 * factura: se elige entre las que tienen saldo (por defecto, la que vence antes,
 * o `invoiceId` si viene) y el monto arranca con el saldo de esa factura.
 * `invoices` viene del detalle; si no (desde "Cobrar" en el listado), se pide.
 * En efectivo se muestra en vivo cuánto se cobra y cuánto es descuento; el
 * split definitivo lo calcula el servidor con la misma fórmula.
 * Para clientes de contado el medio arranca en efectivo; para plazo, sin elegir.
 * onSaved(detalle actualizado). Si el saldo cambió mientras tanto (409), corrige
 * el monto y avisa con onConflict.
 */
export default function PaymentModal({
  open,
  operation,
  invoices: invoicesProp,
  invoiceId,
  defaultDiscountPct = 10,
  onClose,
  onSaved,
  onConflict,
}) {
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [fetched, setFetched] = useState(null); // facturas pedidas al abrir sin `invoices`
  const [loadError, setLoadError] = useState(null);
  const [balanceOverrides, setBalanceOverrides] = useState({}); // id de factura -> centavos (tras un 409)

  const invoices = invoicesProp || fetched;
  const payable = useMemo(
    () =>
      (invoices || [])
        .filter((i) => !i.voided_at)
        .map((i) => ({ ...i, balance: balanceOverrides[i.id] != null ? fromCents(balanceOverrides[i.id]) : i.balance }))
        .filter((i) => i.balance > 0)
        .sort(byDueOrder),
    [invoices, balanceOverrides]
  );

  const loadInvoices = async () => {
    setLoadError(null);
    try {
      const detail = await getOperationDetail(operation.id);
      setFetched(detail.invoices);
    } catch (err) {
      setLoadError(err.message || 'No se pudieron cargar las facturas');
    }
  };

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    setBalanceOverrides({});
    setFetched(null);
    setLoadError(null);
    setForm({
      invoice_id: '',
      // Cliente de contado: casi siempre paga en efectivo. Se ve y se cambia con un clic.
      method: operation?.payment_type === 'contado' ? 'efectivo' : '',
      amount_settled: '',
      discount_pct: String(defaultDiscountPct),
      payment_date: todayYmd(),
    });
    if (!invoicesProp && operation) loadInvoices();
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Cuando llegan las facturas: elegir la pedida o la que vence antes, con su saldo como monto.
  useEffect(() => {
    if (!open || form.invoice_id || !payable.length) return;
    const pick = payable.find((i) => i.id === invoiceId) || payable[0];
    setForm((f) => ({ ...f, invoice_id: String(pick.id), amount_settled: String(pick.balance) }));
  }, [open, payable, invoiceId, form.invoice_id]);

  const selected = payable.find((i) => String(i.id) === form.invoice_id) || null;
  const balanceCents = selected ? toCents(selected.balance) : 0;

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const selectInvoice = (e) => {
    const inv = payable.find((i) => String(i.id) === e.target.value);
    setForm((f) => ({ ...f, invoice_id: e.target.value, amount_settled: inv ? String(inv.balance) : f.amount_settled }));
    setErrors((er) => ({ ...er, invoice_id: undefined, amount_settled: undefined }));
  };

  const settleCents = toCents(form.amount_settled);
  const pct = parseAmountInput(form.discount_pct);
  const isCash = form.method === 'efectivo';
  const pctValid = Number.isFinite(pct) && pct >= 0 && pct <= 100 && form.discount_pct !== '';
  const split = isCash && pctValid && settleCents > 0 ? cashSplitCents(settleCents, pct) : null;
  const remainingCents = selected && settleCents > 0 ? balanceCents - settleCents : null;

  const validate = () => {
    const found = {};
    if (!selected) found.invoice_id = 'Elegí la factura que se paga';
    if (!form.method) found.method = 'Elegí el medio: transferencia o efectivo';
    if (!(settleCents > 0)) found.amount_settled = 'El monto a saldar tiene que ser un número mayor a cero';
    else if (selected && settleCents > balanceCents) {
      found.amount_settled = `No puede superar el saldo de la factura (${formatMoney(fromCents(balanceCents))})`;
    }
    if (isCash && !pctValid) found.discount_pct = 'El descuento tiene que ser un porcentaje entre 0 y 100';
    if (!form.payment_date) found.payment_date = 'Ingresá una fecha válida';
    return found;
  };

  const FIELD_FOCUS = {
    invoice_id: payable.length > 1 ? `payment-invoice-${payable[0].id}` : null,
    method: 'payment-method-transferencia',
    amount_settled: 'payment-amount',
    discount_pct: 'payment-discount',
    payment_date: 'payment-date',
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);
    const found = validate();
    setErrors(found);
    const first = Object.keys(FIELD_FOCUS).find((k) => found[k]);
    if (first) {
      if (FIELD_FOCUS[first]) document.getElementById(FIELD_FOCUS[first])?.focus();
      return;
    }

    setSaving(true);
    try {
      const detail = await registerPayment(operation.id, {
        invoice_id: selected.id,
        method: form.method,
        amount_settled: fromCents(settleCents),
        discount_pct: isCash ? pct : null,
        payment_date: form.payment_date,
      });
      onSaved?.(detail);
    } catch (err) {
      if (err.status === 409 && err.body?.code === 'BALANCE_EXCEEDED') {
        const newBalance = toCents(err.body.balance);
        setBalanceOverrides((o) => ({ ...o, [selected.id]: newBalance }));
        if (newBalance > 0) {
          setForm((f) => ({ ...f, amount_settled: String(fromCents(newBalance)) }));
          setSubmitError(`El saldo de la factura cambió: ahora es ${formatMoney(fromCents(newBalance))}. Revisá el monto y volvé a guardar.`);
        } else {
          setForm((f) => ({ ...f, invoice_id: '' }));
          setSubmitError('Esa factura ya está pagada.');
        }
        onConflict?.();
      } else if (err.status === 409 && err.body?.code === 'INVOICE_NOT_ACTIVE') {
        setSubmitError(err.message);
        setForm((f) => ({ ...f, invoice_id: '' }));
        if (!invoicesProp) loadInvoices();
        onConflict?.();
      } else {
        if (err.body?.fields) setErrors(err.body.fields);
        setSubmitError(err.message || 'No se pudo registrar el pago');
      }
    } finally {
      setSaving(false);
    }
  };

  let content;
  if (!invoices && !loadError) {
    content = (
      <div className="flex justify-center py-8" role="status">
        <LoadingSpinner />
        <span className="sr-only">Cargando facturas…</span>
      </div>
    );
  } else if (loadError) {
    content = (
      <div className="space-y-3">
        <ErrorMessage message={loadError} />
        <Button variant="outline" size="sm" onClick={loadInvoices}>Reintentar</Button>
      </div>
    );
  } else if (!payable.length) {
    content = (
      <div className="space-y-4">
        <p className="text-gray-300" role="status">{submitError || 'No hay facturas con saldo pendiente en esta operación.'}</p>
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    );
  } else {
    content = (
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Al guardar, la vista cierra el modal poniendo operation en null: el contenido se arma igual. */}
        <p className="text-sm text-gray-300">{operation?.customer_name}</p>

        {payable.length > 1 ? (
          <Field id="payment-invoice" label="Factura que se paga" required error={errors.invoice_id} as="fieldset">
            {(aria) => (
              <div role="radiogroup" className="space-y-2" {...aria}>
                {payable.map((inv) => (
                  <label
                    key={inv.id}
                    className={`flex items-center gap-2 cursor-pointer px-3 py-2 rounded border has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-400 ${
                      form.invoice_id === String(inv.id) ? 'border-brand-400 bg-brand-900/40 text-white' : 'border-gray-600 text-gray-200 hover:bg-gray-700'
                    }`}
                  >
                    <input
                      id={`payment-invoice-${inv.id}`}
                      type="radio"
                      name="payment-invoice"
                      value={String(inv.id)}
                      checked={form.invoice_id === String(inv.id)}
                      onChange={selectInvoice}
                      className="accent-brand-500"
                    />
                    {invoiceLabel(inv)}
                  </label>
                ))}
              </div>
            )}
          </Field>
        ) : (
          selected && <p className="text-sm text-gray-100">{invoiceLabel(selected)}</p>
        )}

        <Field id="payment-method" label="Medio" required error={errors.method} as="fieldset">
          {(aria) => (
            <div role="radiogroup" className="flex gap-2" {...aria}>
              {Object.entries(METHOD_LABELS).map(([value, label]) => (
                <label
                  key={value}
                  className={`relative cursor-pointer px-4 py-2 rounded border has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-400 ${
                    form.method === value ? 'border-brand-400 bg-brand-900/40 text-white' : 'border-gray-600 text-gray-200 hover:bg-gray-700'
                  }`}
                >
                  <input
                    id={`payment-method-${value}`}
                    type="radio"
                    name="payment-method"
                    value={value}
                    checked={form.method === value}
                    onChange={set('method')}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            id="payment-amount"
            label="Monto a saldar"
            required
            error={errors.amount_settled}
            hint={selected ? `Saldo de la factura: ${formatMoney(fromCents(balanceCents))}` : undefined}
          >
            {(aria) => (
              <input
                id="payment-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={form.amount_settled ?? ''}
                onChange={set('amount_settled')}
                className={inputClass}
                {...aria}
              />
            )}
          </Field>
          {isCash && (
            <Field id="payment-discount" label="Descuento %" required error={errors.discount_pct}>
              {(aria) => (
                <input
                  id="payment-discount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={form.discount_pct ?? ''}
                  onChange={set('discount_pct')}
                  className={inputClass}
                  {...aria}
                />
              )}
            </Field>
          )}
        </div>

        <div aria-live="polite" className="text-sm space-y-1">
          {split && (
            <p className="text-gray-100">
              → Cobrás <strong>{formatMoney(fromCents(split.cashCents))}</strong> · descuento{' '}
              {formatMoney(fromCents(split.discountCents))}
            </p>
          )}
          {remainingCents != null && remainingCents >= 0 && (
            <p className="text-gray-400">
              {remainingCents === 0
                ? 'Con este pago la factura queda pagada.'
                : `Saldo restante de la factura: ${formatMoney(fromCents(remainingCents))}`}
            </p>
          )}
        </div>

        <Field id="payment-date" label="Fecha" required error={errors.payment_date}>
          {(aria) => (
            <input id="payment-date" type="date" value={form.payment_date ?? ''} onChange={set('payment_date')} className={`${inputClass} sm:max-w-[12rem]`} {...aria} />
          )}
        </Field>

        <div role="alert">{submitError && <ErrorMessage message={submitError} />}</div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving || !selected} aria-busy={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Registrar pago" size="md" busy={saving}>
      {operation && content}
    </Modal>
  );
}
