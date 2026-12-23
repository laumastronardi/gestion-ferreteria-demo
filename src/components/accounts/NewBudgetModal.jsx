import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpTrayIcon } from '@heroicons/react/24/outline';
import Modal from './Modal';
import CustomerFormModal from './CustomerFormModal';
import CustomerPicker from './CustomerPicker';
import { Field, inputClass } from './fields';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { checkPdfFile, uploadBudgetPdf, createOperation } from '../../services/accountsApi';
import { todayYmd, parseAmountInput } from './format';

const initialForm = () => ({
  customer_id: '',
  budget_date: todayYmd(),
  budget_number: '',
  total_amount: '',
});

// upload: { status: 'idle' | 'uploading' | 'done' | 'error', file?, progress, key?, error? }
const IDLE_UPLOAD = { status: 'idle', progress: 0 };

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
}

export default function NewBudgetModal({ open, onClose, customers, onCustomerCreated, onCreated }) {
  const [form, setForm] = useState(initialForm);
  const [upload, setUpload] = useState(IDLE_UPLOAD);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerDraft, setCustomerDraft] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const abortRef = useRef(null);


  useEffect(() => {
    if (!open) return;
    setForm(initialForm());
    setUpload(IDLE_UPLOAD);
    setErrors({});
    setSubmitError(null);
    // Si se cierra el modal con una subida en curso, se cancela.
    return () => abortRef.current?.abort();
  }, [open]);

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const startUpload = async (file) => {
    abortRef.current?.abort();
    const problem = checkPdfFile(file);
    setErrors((er) => ({ ...er, pdf_key: undefined }));
    if (problem) {
      setUpload({ status: 'error', progress: 0, file, error: problem });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setUpload({ status: 'uploading', progress: 0, file });
    try {
      const key = await uploadBudgetPdf(file, {
        signal: controller.signal,
        onProgress: (progress) => setUpload((u) => (u.file === file ? { ...u, progress } : u)),
      });
      setUpload({ status: 'done', progress: 100, file, key });
    } catch (err) {
      if (err.name === 'AbortError') return;
      setUpload({ status: 'error', progress: 0, file, error: err.message || 'No se pudo subir el PDF' });
    }
  };

  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) startUpload(file);
    e.target.value = ''; // permite volver a elegir el mismo archivo tras un error
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) startUpload(file);
  };

  const validate = () => {
    const found = {};
    if (upload.status === 'uploading') found.pdf_key = 'Esperá a que termine de subir el PDF';
    else if (upload.status !== 'done') found.pdf_key = upload.error || 'Subí el PDF del presupuesto';
    if (!form.customer_id) found.customer_id = 'Elegí un cliente';
    if (!form.budget_date) found.budget_date = 'Ingresá una fecha válida';
    if (form.total_amount.trim() !== '' && !(parseAmountInput(form.total_amount) >= 0)) {
      found.total_amount = 'El total tiene que ser un número mayor o igual a cero';
    }
    return found;
  };

  const FIELD_FOCUS = {
    pdf_key: 'budget-pdf',
    customer_id: 'budget-customer',
    budget_date: 'budget-date',
    total_amount: 'budget-total',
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

    setSaving(true);
    try {
      const op = await createOperation({
        customer_id: Number(form.customer_id),
        budget_date: form.budget_date,
        budget_number: form.budget_number,
        total_amount: form.total_amount.trim() === '' ? null : parseAmountInput(form.total_amount),
        pdf_key: upload.key,
        pdf_name: upload.file?.name,
      });
      onCreated?.(op);
    } catch (err) {
      if (err.body?.fields) setErrors(err.body.fields);
      setSubmitError(err.message || 'No se pudo guardar el presupuesto');
    } finally {
      setSaving(false);
    }
  };

  const handleCustomerSaved = (customer) => {
    setCustomerModalOpen(false);
    onCustomerCreated?.(customer);
    setForm((f) => ({ ...f, customer_id: String(customer.id) }));
    setErrors((er) => ({ ...er, customer_id: undefined }));
  };

  const uploading = upload.status === 'uploading';

  return (
    <>
      <Modal open={open} onClose={onClose} title="Nuevo presupuesto" size="lg" busy={saving}>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* PDF */}
          <Field id="budget-pdf" label="PDF del presupuesto" required error={errors.pdf_key} hint="Hasta 10 MB">
            {(aria) => (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                className={`rounded border-2 border-dashed p-4 transition-colors ${
                  dragOver ? 'border-brand-400 bg-brand-900/20' : 'border-gray-600'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="budget-pdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={onFileChange}
                  className="sr-only peer"
                  {...aria}
                />
                <label
                  htmlFor="budget-pdf"
                  className="flex items-center justify-center gap-2 cursor-pointer text-gray-200 rounded peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 p-2"
                >
                  <ArrowUpTrayIcon className="w-5 h-5" aria-hidden="true" />
                  {upload.file ? 'Elegir otro PDF' : 'Arrastrá el PDF acá o hacé clic para elegirlo'}
                </label>

                {upload.file && upload.status !== 'error' && (
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="truncate">{upload.file.name}</span>
                      <span className="text-gray-400 ml-2 whitespace-nowrap">
                        {formatSize(upload.file.size)} · {upload.status === 'done' ? 'Subido' : `${upload.progress}%`}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`Subida de ${upload.file.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={upload.progress}
                      className="h-2 rounded bg-gray-700 overflow-hidden"
                    >
                      <div
                        className={`h-full transition-all ${upload.status === 'done' ? 'bg-green-500' : 'bg-brand-500'}`}
                        style={{ width: `${upload.progress}%` }}
                      />
                    </div>
                  </div>
                )}
                {upload.status === 'error' && !errors.pdf_key && (
                  <p className="mt-2 text-sm text-red-300" role="alert">{upload.error}</p>
                )}
              </div>
            )}
          </Field>

          <CustomerPicker
            id="budget-customer"
            customers={customers}
            value={form.customer_id}
            onChange={(v) => {
              setForm((f) => ({ ...f, customer_id: v }));
              setErrors((er) => ({ ...er, customer_id: undefined }));
            }}
            onNewCustomer={(draft) => {
              setCustomerDraft(draft);
              setCustomerModalOpen(true);
            }}
            error={errors.customer_id}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field id="budget-date" label="Fecha" required error={errors.budget_date}>
              {(aria) => <input id="budget-date" type="date" value={form.budget_date} onChange={set('budget_date')} className={inputClass} {...aria} />}
            </Field>
            <Field id="budget-number" label="Nº presupuesto" error={errors.budget_number}>
              {(aria) => <input id="budget-number" type="text" value={form.budget_number} onChange={set('budget_number')} className={inputClass} autoComplete="off" {...aria} />}
            </Field>
            <Field id="budget-total" label="Total" error={errors.total_amount}>
              {(aria) => (
                <input id="budget-total" type="text" inputMode="decimal" autoComplete="off" value={form.total_amount} onChange={set('total_amount')} className={inputClass} {...aria} />
              )}
            </Field>
          </div>

          <div role="alert">{submitError && <ErrorMessage message={submitError} />}</div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving || uploading} aria-busy={saving}>
              {saving ? 'Guardando…' : uploading ? 'Subiendo PDF…' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Modal>

      <CustomerFormModal
        open={customerModalOpen}
        customer={null}
        draft={customerDraft}
        onClose={() => setCustomerModalOpen(false)}
        onSaved={handleCustomerSaved}
      />
    </>
  );
}
