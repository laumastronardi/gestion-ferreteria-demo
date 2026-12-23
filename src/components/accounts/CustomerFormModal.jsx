import React, { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { Field, inputClass } from './fields';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { createCustomer, updateCustomer } from '../../services/accountsApi';

const EMPTY = { name: '', code: '', payment_type: 'contado', payment_term_days: '', phone: '', email: '', cuit: '', notes: '' };
const TERM_DAYS_MSG = 'El plazo tiene que ser un número entero de días mayor a cero';

/** Misma regla que server/services/accounts/validate.js (el servidor la repite). */
function validate(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'El nombre es obligatorio';
  if (form.code.trim() && !/^\d+$/.test(form.code.trim())) errors.code = 'El código tiene que ser un número';
  if (form.payment_type === 'plazo') {
    const raw = String(form.payment_term_days).trim();
    if (!/^\d+$/.test(raw) || Number(raw) <= 0) errors.payment_term_days = TERM_DAYS_MSG;
  }
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'El email no es válido';
  }
  return errors;
}

/**
 * Alta/edición de cliente. `customer` null = alta. `onSaved(customer)` recibe
 * el cliente guardado (desde "Nuevo presupuesto" queda seleccionado).
 * `draft`: valores iniciales del alta (los datos que la IA leyó del PDF).
 */
export default function CustomerFormModal({ open, customer, draft, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const nameRef = useRef(null);
  const daysRef = useRef(null);
  const isEdit = Boolean(customer?.id);

  useEffect(() => {
    if (!open) return;
    setForm(
      customer
        ? {
            ...EMPTY,
            ...Object.fromEntries(Object.entries(customer).map(([k, v]) => [k, v ?? ''])),
            payment_term_days: customer.payment_term_days ?? '',
          }
        : { ...EMPTY, ...(draft || {}) }
    );
    setErrors({});
    setSubmitError(null);
    // draft solo importa al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const choosePaymentType = (type) => {
    setForm((f) => ({ ...f, payment_type: type }));
    // Al elegir Plazo aparece "Días" y se enfoca (ui-ux.md).
    if (type === 'plazo') setTimeout(() => daysRef.current?.focus(), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setSubmitError(null);
    if (Object.keys(found).length) {
      const firstField = Object.keys(found)[0];
      document.getElementById(`customer-${firstField}`)?.focus();
      return;
    }

    const payload = {
      name: form.name.trim(),
      code: form.code.trim() || null,
      payment_type: form.payment_type,
      payment_term_days: form.payment_type === 'plazo' ? Number(form.payment_term_days) : null,
      phone: form.phone,
      email: form.email,
      cuit: form.cuit,
      notes: form.notes,
    };

    setSaving(true);
    try {
      const saved = isEdit ? await updateCustomer(customer.id, payload) : await createCustomer(payload);
      onSaved?.(saved);
    } catch (err) {
      if (err.body?.fields) setErrors(err.body.fields);
      setSubmitError(err.message || 'No se pudo guardar el cliente');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Editar cliente' : 'Nuevo cliente'} initialFocusRef={nameRef} busy={saving}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_9rem] gap-4">
          <Field id="customer-name" label="Nombre" required error={errors.name}>
            {(aria) => (
              <input ref={nameRef} id="customer-name" type="text" value={form.name} onChange={set('name')} className={inputClass} autoComplete="off" {...aria} />
            )}
          </Field>
          <Field id="customer-code" label="Código" error={errors.code} hint="El Nº antes del nombre en los PDF">
            {(aria) => (
              <input id="customer-code" type="text" inputMode="numeric" value={form.code} onChange={set('code')} className={inputClass} autoComplete="off" maxLength={20} {...aria} />
            )}
          </Field>
        </div>

        <Field id="customer-payment_type" label="Condición de pago" required error={errors.payment_type} as="fieldset">
          {(aria) => (
            <div role="radiogroup" className="flex gap-4" {...aria}>
              {[
                ['contado', 'Contado'],
                ['plazo', 'Plazo'],
              ].map(([value, label]) => (
                <label key={value} className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    id={value === 'contado' ? 'customer-payment_type' : undefined}
                    type="radio"
                    name="payment_type"
                    value={value}
                    checked={form.payment_type === value}
                    onChange={() => choosePaymentType(value)}
                    className="accent-brand-500 focus-visible:ring-2 focus-visible:ring-brand-400"
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
        </Field>

        {form.payment_type === 'plazo' && (
          <Field id="customer-payment_term_days" label="Días" required error={errors.payment_term_days} hint="Días corridos desde la factura">
            {(aria) => (
              <input
                ref={daysRef}
                id="customer-payment_term_days"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={form.payment_term_days}
                onChange={set('payment_term_days')}
                className={`${inputClass} max-w-[10rem]`}
                {...aria}
              />
            )}
          </Field>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field id="customer-phone" label="Teléfono" error={errors.phone}>
            {(aria) => <input id="customer-phone" type="tel" value={form.phone} onChange={set('phone')} className={inputClass} {...aria} />}
          </Field>
          <Field id="customer-email" label="Email" error={errors.email}>
            {(aria) => <input id="customer-email" type="email" value={form.email} onChange={set('email')} className={inputClass} {...aria} />}
          </Field>
          <Field id="customer-cuit" label="CUIT" error={errors.cuit}>
            {(aria) => <input id="customer-cuit" type="text" value={form.cuit} onChange={set('cuit')} className={inputClass} {...aria} />}
          </Field>
        </div>

        <Field id="customer-notes" label="Notas" error={errors.notes}>
          {(aria) => <textarea id="customer-notes" rows={2} value={form.notes} onChange={set('notes')} className={inputClass} {...aria} />}
        </Field>

        <div role="alert">{submitError && <ErrorMessage message={submitError} />}</div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving} aria-busy={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
