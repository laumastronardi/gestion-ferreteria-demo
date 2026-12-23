import React, { useEffect, useState } from 'react';
import Modal from './Modal';
import CustomerFormModal from './CustomerFormModal';
import CustomerPicker from './CustomerPicker';
import PdfUploadField, { usePdfUpload } from './PdfUploadField';
import { Field, inputClass } from './fields';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { attachInvoice, createInvoiceOperation } from '../../services/accountsApi';
import { todayYmd, formatDay, addDaysYmd, parseAmountInput } from './format';

const initialForm = () => ({ customer_id: '', invoice_number: '', remito_number: '', invoice_date: todayYmd(), amount: '' });

const PDF_MISSING = 'Subí el PDF de la factura';

/** "Vence el DD/MM/AAAA (plazo N días)" o el aviso de contado, según la condición del cliente. */
function dueHint(condition, invoiceDate) {
  if (!condition) return undefined;
  if (condition.payment_type !== 'plazo' || !condition.payment_term_days) return 'Cliente de contado: sin vencimiento';
  const due = invoiceDate ? addDaysYmd(invoiceDate, condition.payment_term_days) : null;
  const n = condition.payment_term_days;
  const plazo = `plazo ${n} ${n === 1 ? 'día' : 'días'}`;
  return due ? `Vence el ${formatDay(due)} (${plazo})` : `Vence a los ${n} días de la fecha (${plazo})`;
}

/**
 * Carga de factura en dos modos:
 * - `attach`: adjunta a `operation` (desde el panel de cobros). onSaved(detalle).
 * - `new`: "Nueva factura", crea una operación de origen factura para el cliente
 *   elegido. onSaved(fila del listado).
 */
export default function InvoiceFormModal({ open, mode, operation, customers = [], onCustomerCreated, onClose, onSaved }) {
  const isNew = mode === 'new';
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerDraft, setCustomerDraft] = useState(null);
  const { upload, start, reset } = usePdfUpload('facturas', PDF_MISSING);


  useEffect(() => {
    if (!open) return;
    // Primera factura de un presupuesto: el monto arranca con el total presupuestado (editable).
    const budgetTotal = !isNew && !operation?.active_invoice_count && operation?.total_amount > 0 ? String(operation.total_amount) : '';
    setForm({ ...initialForm(), amount: budgetTotal });
    setErrors({});
    setSubmitError(null);
    reset();
    // Solo al abrir: la operación no cambia mientras el modal está abierto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset]);

  const set = (field) => (e) => {
    const v = e?.target ? e.target.value : e;
    setForm((f) => ({ ...f, [field]: v }));
    setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const onFile = (file) => {
    setErrors((er) => ({ ...er, pdf_key: undefined }));
    start(file);
  };

  const condition = isNew ? customers.find((c) => String(c.id) === form.customer_id) : operation;

  const validate = () => {
    const found = {};
    if (upload.status === 'uploading') found.pdf_key = 'Esperá a que termine de subir el PDF';
    else if (upload.status !== 'done') found.pdf_key = upload.error || PDF_MISSING;
    if (isNew && !form.customer_id) found.customer_id = 'Elegí un cliente';
    if (!form.invoice_number.trim()) found.invoice_number = 'Ingresá el número de factura';
    if (!form.invoice_date) found.invoice_date = 'Ingresá una fecha válida';
    if (!(parseAmountInput(form.amount) > 0)) found.amount = 'El monto tiene que ser un número mayor a cero';
    return found;
  };

  // En el orden visual: el foco va al primer campo con error.
  const FIELD_FOCUS = {
    pdf_key: 'invoice-pdf',
    customer_id: 'invoice-customer',
    invoice_number: 'invoice-number',
    remito_number: 'invoice-remito',
    invoice_date: 'invoice-date',
    amount: 'invoice-amount',
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);
    const found = validate();
    setErrors(found);
    const first = Object.keys(FIELD_FOCUS).find((k) => found[k]);
    if (first) {
      document.getElementById(FIELD_FOCUS[first])?.focus();
      return;
    }

    const payload = {
      invoice_number: form.invoice_number,
      remito_number: form.remito_number.trim() || null,
      invoice_date: form.invoice_date,
      amount: parseAmountInput(form.amount),
      pdf_key: upload.key,
      pdf_name: upload.file?.name,
    };
    setSaving(true);
    try {
      const result = isNew
        ? await createInvoiceOperation({ ...payload, customer_id: Number(form.customer_id) })
        : await attachInvoice(operation.id, payload);
      onSaved?.(result);
    } catch (err) {
      if (err.body?.fields) setErrors(err.body.fields);
      setSubmitError(err.message || 'No se pudo guardar la factura');
    } finally {
      setSaving(false);
    }
  };

  const handleCustomerSaved = (customer) => {
    setCustomerModalOpen(false);
    onCustomerCreated?.(customer);
    set('customer_id')(String(customer.id));
  };

  const uploading = upload.status === 'uploading';
  const title = isNew ? 'Nueva factura' : `Cargar factura · ${operation?.customer_name || ''}`;

  return (
    <>
      <Modal open={open} onClose={onClose} title={title} size="lg" busy={saving}>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <PdfUploadField id="invoice-pdf" label="PDF de la factura" upload={upload} onFile={onFile} error={errors.pdf_key} />

          {isNew && (
            <CustomerPicker
              id="invoice-customer"
              customers={customers}
              value={form.customer_id}
              onChange={set('customer_id')}
              onNewCustomer={(draft) => {
                setCustomerDraft(draft);
                setCustomerModalOpen(true);
              }}
              error={errors.customer_id}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="invoice-number" label="Nº de factura" required error={errors.invoice_number}>
              {(aria) => (
                <input id="invoice-number" type="text" value={form.invoice_number} onChange={set('invoice_number')} className={inputClass} autoComplete="off" maxLength={50} {...aria} />
              )}
            </Field>
            <Field id="invoice-remito" label="Nº de remito" error={errors.remito_number}>
              {(aria) => (
                <input id="invoice-remito" type="text" value={form.remito_number} onChange={set('remito_number')} className={inputClass} autoComplete="off" maxLength={50} {...aria} />
              )}
            </Field>
            <Field id="invoice-date" label="Fecha" required error={errors.invoice_date}>
              {(aria) => <input id="invoice-date" type="date" value={form.invoice_date} onChange={set('invoice_date')} className={inputClass} {...aria} />}
            </Field>
            <Field id="invoice-amount" label="Monto" required error={errors.amount}>
              {(aria) => (
                <input id="invoice-amount" type="text" inputMode="decimal" autoComplete="off" value={form.amount} onChange={set('amount')} className={inputClass} {...aria} />
              )}
            </Field>
          </div>

          {condition && (
            <p className="text-sm text-gray-300" aria-live="polite">
              {dueHint(condition, form.invoice_date)}
            </p>
          )}


          <div role="alert">{submitError && <ErrorMessage message={submitError} />}</div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving || uploading} aria-busy={saving}>
              {saving ? 'Guardando…' : uploading ? 'Subiendo PDF…' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Modal>

      {isNew && (
        <CustomerFormModal
          open={customerModalOpen}
          customer={null}
          draft={customerDraft}
          onClose={() => setCustomerModalOpen(false)}
          onSaved={handleCustomerSaved}
        />
      )}
    </>
  );
}
