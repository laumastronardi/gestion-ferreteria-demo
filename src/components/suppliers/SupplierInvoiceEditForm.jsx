import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, CheckIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import {
  Card,
  DEFAULT_GROSS_INCOME_PCT,
  DecimalInput,
  DueDateText,
  FormField,
  IVA_OPTIONS,
  MoneyInput,
  Segmented,
  StatusChip,
  Switch,
  TaxLine,
  computeTotals,
  formatMoney,
  formatPct,
  inputClass,
  normalizeIvaPercentage,
  num,
} from './invoiceFormKit';
import { Button } from '../ui/Button';
import { useFocusTrap } from '../ui/useFocusTrap';
import { getCurrentDateString, formatDateDisplay } from '../../utils/dateTime';
import { formatDateForInput } from '../../utils/invoiceUtils';
import { getInvoicePaymentStatus } from '../../utils/paymentTerms';
import {
  PAYMENT_STATUS,
  PAYMENT_STATUS_LABELS,
  INVOICE_TYPES,
  INVOICE_TYPE_LABELS,
  calculateInvoiceType,
} from '../../services/suppliers/types';

/**
 * Editor de facturas de proveedor a pantalla completa.
 *
 * - Barra superior fija: volver, ruta, cambios sin guardar, Guardar (Ctrl+S).
 * - Centro: los datos, con el monto neto como campo principal y cada
 *   impuesto como renglón con su importe calculado al lado.
 * - Derecha: cómo queda la factura en el listado, el pago como línea de
 *   tiempo y el desglose con el total.
 *
 * El objeto que recibe `onSave` tiene la misma forma que antes del rediseño.
 */

const PAYMENT_STEPS = [
  { value: PAYMENT_STATUS.PENDING, description: 'Falta pagarla' },
  { value: PAYMENT_STATUS.PREPARED, description: 'Lista para pagar' },
  { value: PAYMENT_STATUS.PAID, description: 'Ya se pagó' },
];

const EMPTY_FORM = {
  supplier_id: '',
  invoice_number: '',
  invoice_date: '',
  net_amount: '',
  discount: '',
  other_charges: '',
  apply_gross_income: false,
  gross_income_percentage: String(DEFAULT_GROSS_INCOME_PCT),
  notes: '',
  payment_status: PAYMENT_STATUS.PENDING,
  payment_date: '',
};

function ivaFromInvoice(invoice) {
  if (invoice.iva_percentage != null && invoice.iva_percentage !== '') {
    return normalizeIvaPercentage(invoice.iva_percentage);
  }
  // Facturas viejas: IVA en columnas separadas.
  if (num(invoice.iva_21) > 0) return '21';
  if (num(invoice.iva_10_5) > 0) return '10.5';
  return '';
}

function formFromInvoice(invoice) {
  if (!invoice) return { ...EMPTY_FORM, invoice_date: getCurrentDateString() };
  return {
    supplier_id: invoice.supplier_id ? String(invoice.supplier_id) : '',
    invoice_number: invoice.invoice_number || '',
    invoice_date: formatDateForInput(invoice.invoice_date) || getCurrentDateString(),
    net_amount: invoice.net_amount ?? '',
    discount: invoice.discount ?? '',
    other_charges: invoice.other_charges ?? '',
    apply_gross_income: invoice.apply_gross_income === true || invoice.apply_gross_income === 1 || invoice.apply_gross_income === '1',
    gross_income_percentage: invoice.gross_income_percentage || String(DEFAULT_GROSS_INCOME_PCT),
    notes: invoice.notes || '',
    payment_status: invoice.payment_status || PAYMENT_STATUS.PENDING,
    payment_date: formatDateForInput(invoice.payment_date) || '',
  };
}

// ------------------------------------------------------------------ editor

const SupplierInvoiceEditForm = ({ invoice, suppliers = [], onSave, onClose, loading = false }) => {
  const containerRef = useRef(null);
  const headingRef = useRef(null);
  const formRef = useRef(null);
  const headingId = useId();
  const refs = {
    supplier: useRef(null),
    newSupplier: useRef(null),
    invoice_number: useRef(null),
    invoice_date: useRef(null),
    amounts: useRef(null),
    payment_date: useRef(null),
  };

  const initial = useMemo(
    () => ({ form: formFromInvoice(invoice), iva: invoice ? ivaFromInvoice(invoice) : '21' }),
    [invoice]
  );
  const [formData, setFormData] = useState(initial.form);
  const [ivaPercentage, setIvaPercentage] = useState(initial.iva);
  const [errors, setErrors] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');

  useEffect(() => {
    setFormData(initial.form);
    setIvaPercentage(initial.iva);
    setErrors({});
    setSubmitAttempted(false);
  }, [initial]);

  const totals = computeTotals(formData, ivaPercentage);
  const isEditing = Boolean(invoice);
  const isDirty =
    JSON.stringify(formData) !== JSON.stringify(initial.form) || ivaPercentage !== initial.iva || newSupplierName.trim() !== '';
  const supplier = suppliers.find((s) => String(s.id) === String(formData.supplier_id));
  const supplierLabel = showNewSupplier ? newSupplierName.trim() || 'Proveedor nuevo' : supplier?.name || 'Sin proveedor';
  const invoiceType = calculateInvoiceType(totals.net);
  const typeLabel = INVOICE_TYPE_LABELS[invoiceType] || 'Comprobante';
  const isCreditNote = invoiceType === INVOICE_TYPES.CREDIT_NOTE;
  const dueStatus = getInvoicePaymentStatus({
    invoice_date: formData.invoice_date,
    payment_status: formData.payment_status,
    suppliers: { payment_term_days: supplier?.payment_term_days ?? invoice?.suppliers?.payment_term_days },
  });

  const requestClose = () => {
    if (loading) return;
    if (isDirty && !window.confirm('Tenés cambios sin guardar. ¿Querés descartarlos?')) return;
    onClose();
  };

  useFocusTrap(containerRef, { onEscape: requestClose, initialFocusRef: headingRef });

  // Ctrl+S / Cmd+S guarda.
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        formRef.current?.requestSubmit?.();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const clearError = (...keys) => setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.includes(k))));

  const setField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    clearError(field, ...(field.endsWith('_amount') ? ['amounts'] : []));
  };

  const handleSupplierChange = (supplierId) => {
    const next = suppliers.find((s) => String(s.id) === String(supplierId));
    setFormData((prev) => ({
      ...prev,
      supplier_id: supplierId,
      // El proveedor puede tener un descuento habitual: se propone, el usuario puede cambiarlo.
      ...(next && num(next.discount) > 0 ? { discount: next.discount } : {}),
    }));
    clearError('supplier');
  };

  const toggleNewSupplier = () => {
    const next = !showNewSupplier;
    setShowNewSupplier(next);
    setNewSupplierName('');
    if (next) setFormData((prev) => ({ ...prev, supplier_id: '' }));
    setTimeout(() => (next ? refs.newSupplier : refs.supplier).current?.focus(), 0);
  };

  const handlePaymentStatusChange = (status) => {
    setFormData((prev) => ({
      ...prev,
      payment_status: status,
      // Al marcar "Pagado" se propone la fecha de hoy; en otro estado no hay fecha de pago.
      payment_date: status === PAYMENT_STATUS.PAID ? prev.payment_date || getCurrentDateString() : '',
    }));
    clearError('payment_date');
  };

  const validate = () => {
    const next = {};
    if (!formData.supplier_id && !newSupplierName.trim()) next.supplier = 'Elegí un proveedor o creá uno nuevo';
    if (!formData.invoice_number) next.invoice_number = 'Ingresá el número de factura';
    else if (!/^\d+$/.test(formData.invoice_number)) next.invoice_number = 'Solo números, sin letras ni guiones';
    if (!formData.invoice_date) next.invoice_date = 'Ingresá la fecha de la factura';
    if (totals.net === 0) {
      next.amounts = 'Ingresá el monto (negativo si es nota de crédito)';
    }
    if (formData.payment_status === PAYMENT_STATUS.PAID && !formData.payment_date) {
      next.payment_date = 'Ingresá la fecha en que se pagó';
    }
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setSubmitAttempted(true);
    const found = validate();
    setErrors(found);

    const firstKey = ['supplier', 'invoice_number', 'invoice_date', 'amounts', 'payment_date'].find((k) => found[k]);
    if (firstKey) {
      const target = firstKey === 'supplier' && showNewSupplier ? refs.newSupplier : refs[firstKey];
      setTimeout(() => {
        target.current?.focus();
        target.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      }, 0);
      return;
    }

    const ivaPctValue = totals.net ? totals.ivaPct : 0;
    const ivaAmountValue = totals.net ? totals.iva : 0;

    await onSave(
      {
        ...formData,
        // Columnas viejas de IVA, por compatibilidad con quien todavía las lea.
        iva_21: ivaPctValue === 21 ? ivaAmountValue.toFixed(2) : '',
        iva_10_5: ivaPctValue === 10.5 ? ivaAmountValue.toFixed(2) : '',
        total_amount: totals.total,
        net_amount: totals.net,
        iva_percentage: ivaPctValue,
        iva_amount: ivaAmountValue,
        discount: totals.discountPct,
        other_charges: totals.otherCharges,
        apply_gross_income: formData.apply_gross_income,
        gross_income_percentage: totals.grossIncomePct,
        gross_income_amount: totals.grossIncome,
        payment_status: formData.payment_status,
        payment_date: formData.payment_status === PAYMENT_STATUS.PAID && formData.payment_date ? formData.payment_date : null,
      },
      newSupplierName
    );
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const grossIncomeDetail = !formData.apply_gross_income
    ? 'Sin retención'
    : totals.net === 0
      ? 'No suma: falta el monto neto'
      : `${formatPct(totals.grossIncomePct)} sobre el monto neto`;
  const pageTitle = isEditing ? `Factura Nº ${formData.invoice_number || '—'}` : 'Nueva factura';

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className="fixed inset-0 z-50 flex flex-col bg-gray-900 text-gray-100"
    >
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
        {/* ------------------------------------------------ barra superior */}
        <header className="flex shrink-0 items-center gap-3 border-b border-gray-800 bg-gray-900/95 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={requestClose}
            aria-label="Volver al listado de facturas"
            className="rounded-md p-2 text-gray-400 hover:bg-gray-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          >
            <ArrowLeftIcon className="h-5 w-5" aria-hidden="true" />
          </button>
          <nav aria-label="Ruta" className="hidden min-w-0 sm:block">
            <ol className="flex items-center gap-1.5 text-sm text-gray-400">
              <li>Compras</li>
              <li aria-hidden="true"><ChevronRightIcon className="h-3.5 w-3.5" /></li>
              <li>Facturas</li>
              <li aria-hidden="true"><ChevronRightIcon className="h-3.5 w-3.5" /></li>
              <li aria-current="page" className="truncate font-medium text-gray-100">{pageTitle}</li>
            </ol>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {isDirty && (
              <span className="hidden items-center gap-1.5 text-sm text-amber-300 md:inline-flex" role="status">
                <span className="h-2 w-2 rounded-full bg-amber-300" aria-hidden="true" />
                Cambios sin guardar
              </span>
            )}
            <Button type="button" variant="outline" onClick={requestClose} disabled={loading} className="hidden sm:inline-block">
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={loading} aria-busy={loading || undefined} title="Guardar (Ctrl+S)">
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon className="h-4 w-4" aria-hidden="true" />
                {loading ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Crear factura'}
              </span>
            </Button>
          </div>
        </header>

        {/* ------------------------------------------------ contenido */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 pb-28 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8 lg:py-8 lg:pb-8">
            {/* ---------------------------------------- columna principal */}
            <div className="space-y-6">
              {/* Encabezado */}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 id={headingId} ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-white focus:outline-none sm:text-3xl">
                    {supplierLabel}
                  </h1>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${isCreditNote ? 'bg-red-900/60 text-red-200' : 'bg-gray-700 text-gray-200'}`}>
                    {typeLabel}
                  </span>
                </div>
                <p className="mt-1 text-gray-400">
                  {formData.invoice_number ? `Nº ${formData.invoice_number}` : 'Sin número'}
                  {formData.invoice_date && ` · ${formatDateDisplay(formData.invoice_date)}`}
                </p>
              </div>

              {submitAttempted && errorCount > 0 && (
                <div role="alert" className="rounded-lg border border-red-500/50 bg-red-900/30 px-4 py-3 text-sm text-red-200">
                  {errorCount === 1 ? 'Hay 1 dato para revisar.' : `Hay ${errorCount} datos para revisar.`} Están marcados en rojo.
                </div>
              )}

              <Card title="Comprobante" titleId="invoice-card-comprobante">
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField id="invoice-supplier" label="Proveedor" required error={errors.supplier} className="sm:col-span-2">
                    {(aria) => (
                      <div>
                        {showNewSupplier ? (
                          <input
                            id="invoice-supplier"
                            ref={refs.newSupplier}
                            type="text"
                            value={newSupplierName}
                            onChange={(e) => {
                              setNewSupplierName(e.target.value);
                              clearError('supplier');
                            }}
                            placeholder="Nombre del proveedor nuevo"
                            className={inputClass}
                            {...aria}
                          />
                        ) : (
                          <select
                            id="invoice-supplier"
                            ref={refs.supplier}
                            value={formData.supplier_id}
                            onChange={(e) => handleSupplierChange(e.target.value)}
                            className={inputClass}
                            {...aria}
                          >
                            <option value="">Elegí un proveedor</option>
                            {suppliers.map((s) => (
                              <option key={s.id} value={String(s.id)}>{s.name}</option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={toggleNewSupplier}
                          className="mt-2 rounded text-sm text-brand-300 underline-offset-2 hover:text-brand-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                        >
                          {showNewSupplier ? 'Elegir un proveedor existente' : '+ Crear proveedor nuevo'}
                        </button>
                      </div>
                    )}
                  </FormField>
                  <FormField id="invoice-number" label="Número de factura" required error={errors.invoice_number}>
                    {(aria) => (
                      <input
                        id="invoice-number"
                        ref={refs.invoice_number}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={formData.invoice_number}
                        onChange={(e) => setField('invoice_number', e.target.value)}
                        placeholder="Ej: 00001234"
                        className={`${inputClass} tabular-nums`}
                        {...aria}
                      />
                    )}
                  </FormField>
                  <FormField id="invoice-date" label="Fecha" required error={errors.invoice_date}>
                    {(aria) => (
                      <input
                        id="invoice-date"
                        ref={refs.invoice_date}
                        type="date"
                        value={formData.invoice_date}
                        onChange={(e) => setField('invoice_date', e.target.value)}
                        className={inputClass}
                        {...aria}
                      />
                    )}
                  </FormField>
                </div>
              </Card>

              <Card title="Importes" titleId="invoice-card-importes">
                <FormField
                  id="invoice-net"
                  label="Monto neto"
                  hint="Sin IVA. Si es nota de crédito, en negativo."
                  error={errors.amounts}
                >
                  {(aria) => (
                    <MoneyInput
                      id="invoice-net"
                      inputRef={refs.amounts}
                      size="lg"
                      value={formData.net_amount}
                      onChange={(v) => setField('net_amount', v)}
                      {...aria}
                    />
                  )}
                </FormField>

                <div className="mt-2 divide-y divide-gray-700/70 border-y border-gray-700/70">
                  <TaxLine
                    title="IVA"
                    detail={totals.net === 0 && ivaPercentage ? 'Falta el monto neto' : 'Sobre el monto neto'}
                    control={<Segmented name="invoice-iva" label="IVA" options={IVA_OPTIONS} value={ivaPercentage} onChange={setIvaPercentage} />}
                    amount={totals.iva}
                  />
                  <TaxLine
                    title={<label htmlFor="invoice-gross-income" className="cursor-pointer">Retención de IIBB</label>}
                    detail={grossIncomeDetail}
                    detailId="invoice-gross-income-detail"
                    detailTone={formData.apply_gross_income && totals.net === 0 ? 'warning' : 'muted'}
                    control={
                      <Switch
                        id="invoice-gross-income"
                        checked={formData.apply_gross_income}
                        onChange={(v) => setField('apply_gross_income', v)}
                        describedBy="invoice-gross-income-detail"
                      />
                    }
                    amount={totals.grossIncome}
                  />
                </div>

                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  <FormField id="invoice-other" label="Otros cargos" hint="Fletes o ajustes">
                    {(aria) => (
                      <MoneyInput id="invoice-other" value={formData.other_charges} onChange={(v) => setField('other_charges', v)} {...aria} />
                    )}
                  </FormField>
                  <FormField
                    id="invoice-discount"
                    label="Descuento"
                    hint={totals.discountAmount ? `− ${formatMoney(totals.discountAmount)}` : 'Sobre el subtotal'}
                  >
                    {(aria) => (
                      <div className="relative">
                        <DecimalInput
                          id="invoice-discount"
                          kind="percent"
                          value={formData.discount}
                          onChange={(v) => setField('discount', v)}
                          placeholder="0"
                          className="pr-8"
                          {...aria}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-gray-500" aria-hidden="true">
                          %
                        </span>
                      </div>
                    )}
                  </FormField>
                </div>
              </Card>

              <Card title="Notas" titleId="invoice-card-notas">
                <label htmlFor="invoice-notes" className="sr-only">Observaciones</label>
                <textarea
                  id="invoice-notes"
                  rows={3}
                  value={formData.notes}
                  onChange={(e) => setField('notes', e.target.value)}
                  placeholder="Observaciones (opcional)"
                  className={`${inputClass} resize-y`}
                />
              </Card>
            </div>

            {/* ---------------------------------------- columna lateral */}
            <aside className="flex flex-col gap-6 lg:sticky lg:top-8 lg:self-start" aria-label="Resumen de la factura">
              <Card title="Así queda en el listado" titleId="invoice-card-preview" className="order-last lg:order-none">
                <div className="rounded-lg border border-gray-700 bg-gray-900 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{supplierLabel}</p>
                      <p className="text-sm text-gray-400">
                        {formData.invoice_number ? `Nº ${formData.invoice_number}` : 'Sin número'}
                        {formData.invoice_date && ` · ${formatDateDisplay(formData.invoice_date)}`}
                      </p>
                    </div>
                    <p className={`shrink-0 font-semibold tabular-nums ${totals.total < 0 ? 'text-red-300' : 'text-white'}`}>
                      {formatMoney(totals.total)}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <StatusChip status={formData.payment_status} />
                    <span className="text-gray-300">{typeLabel}</span>
                  </div>
                  <p className="mt-1.5 text-sm">
                    <DueDateText status={dueStatus} />
                  </p>
                </div>
              </Card>

              <Card title="Pago" titleId="invoice-card-pago">
                <fieldset>
                  <legend className="sr-only">Estado de pago</legend>
                  <ol className="space-y-1">
                    {PAYMENT_STEPS.map((step, i) => {
                      const selected = formData.payment_status === step.value;
                      const current = PAYMENT_STEPS.findIndex((s) => s.value === formData.payment_status);
                      const reached = current >= i;
                      const nextReached = current >= i + 1;
                      return (
                        <li key={step.value} className="relative">
                          {i < PAYMENT_STEPS.length - 1 && (
                            <span
                              aria-hidden="true"
                              className={`absolute left-[0.6875rem] top-8 h-[calc(100%-1.5rem)] w-0.5 ${nextReached ? 'bg-brand-700' : 'bg-gray-700'}`}
                            />
                          )}
                          <label className="flex cursor-pointer items-start gap-3 rounded-lg p-1.5 hover:bg-gray-700/40">
                            <input
                              type="radio"
                              name="invoice-payment-status"
                              value={step.value}
                              checked={selected}
                              onChange={() => handlePaymentStatusChange(step.value)}
                              className="peer sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 ${
                                reached ? 'border-brand-600 bg-brand-700' : 'border-gray-600 bg-gray-800'
                              }`}
                            >
                              {reached && <CheckIcon className="h-3.5 w-3.5 text-white" />}
                            </span>
                            <span>
                              <span className={`block font-medium ${selected ? 'text-white' : 'text-gray-300'}`}>
                                {PAYMENT_STATUS_LABELS[step.value]}
                              </span>
                              <span className="block text-sm text-gray-500">{step.description}</span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ol>
                </fieldset>
                {formData.payment_status === PAYMENT_STATUS.PAID && (
                  <FormField id="invoice-payment-date" label="Fecha de pago" required error={errors.payment_date} className="mt-4 pl-10">
                    {(aria) => (
                      <input
                        id="invoice-payment-date"
                        ref={refs.payment_date}
                        type="date"
                        value={formData.payment_date || ''}
                        onChange={(e) => setField('payment_date', e.target.value)}
                        className={inputClass}
                        {...aria}
                      />
                    )}
                  </FormField>
                )}
              </Card>

              <Card title="Total" titleId="invoice-card-total">
                <dl className="space-y-1.5 text-sm">
                  {[
                    ['Monto neto', totals.net],
                    [`IVA ${formatPct(totals.ivaPct)}`, totals.iva],
                    [`IIBB ${formatPct(totals.grossIncomePct)}`, totals.grossIncome],
                    ['Otros cargos', totals.otherCharges],
                  ]
                    .filter(([, v]) => v !== 0)
                    .map(([label, v]) => (
                      <div key={label} className="flex justify-between gap-4">
                        <dt className="text-gray-400">{label}</dt>
                        <dd className="tabular-nums text-gray-100">{formatMoney(v)}</dd>
                      </div>
                    ))}
                  {totals.discountAmount !== 0 && (
                    <>
                      <div className="flex justify-between gap-4 border-t border-gray-700 pt-1">
                        <dt className="text-gray-300">Total sin descuento</dt>
                        <dd className="tabular-nums text-gray-100">{formatMoney(totals.subtotal)}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-gray-400">Descuento {formatPct(totals.discountPct)}</dt>
                        <dd className="tabular-nums text-red-300">− {formatMoney(totals.discountAmount)}</dd>
                      </div>
                    </>
                  )}
                  {totals.subtotal === 0 && <p className="text-gray-500">Cargá los importes para ver el total.</p>}
                </dl>
                <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-gray-700 pt-4">
                  <span className="font-semibold">Total</span>
                  <span aria-live="polite" className={`text-3xl font-bold tabular-nums ${totals.total < 0 ? 'text-red-300' : 'text-white'}`}>
                    {formatMoney(totals.total)}
                  </span>
                </div>
              </Card>
            </aside>
          </div>
        </main>

        {/* Total fijo abajo en pantallas chicas (en grandes está en la columna lateral). */}
        <div className="fixed inset-x-0 bottom-0 flex items-center justify-between gap-4 border-t border-gray-800 bg-gray-900/95 px-4 py-3 lg:hidden" aria-hidden="true">
          <span className="text-sm text-gray-400">Total</span>
          <span className={`text-xl font-bold tabular-nums ${totals.total < 0 ? 'text-red-300' : 'text-white'}`}>{formatMoney(totals.total)}</span>
        </div>
      </form>
    </div>
  );
};

export default SupplierInvoiceEditForm;

export { computeTotals, normalizeIvaPercentage, parseDecimalInput, formatDecimalDisplay } from './invoiceFormKit';
