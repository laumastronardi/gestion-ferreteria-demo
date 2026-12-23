import React, { useState } from 'react';
import { PAYMENT_STATUS, PAYMENT_STATUS_LABELS } from '../../services/suppliers/types';
import { formatDateDisplay } from '../../utils/dateTime';
import { DEFAULT_GROSS_INCOME_PCT, computeInvoiceTotals } from '../../utils/invoiceCalculations';

/**
 * Piezas compartidas por los formularios de facturas de proveedor (carga y
 * edición): campos decimales con formato argentino, controles, tarjetas,
 * cálculo de totales y formatos de importes.
 */

export { DEFAULT_GROSS_INCOME_PCT };

export const inputClass =
  'w-full border border-gray-600 p-2 rounded bg-gray-700 text-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 aria-[invalid=true]:border-red-400';

export const IVA_OPTIONS = [
  { value: '', label: 'Sin IVA' },
  { value: '10.5', label: '10,5 %' },
  { value: '21', label: '21 %' },
];

export const num = (v) => parseFloat(v) || 0;

/** MySQL devuelve "21.00": se normaliza a "21" / "10.5" / "" para que coincida con las opciones. */
export function normalizeIvaPercentage(value) {
  const n = parseFloat(value);
  if (n === 21) return '21';
  if (n === 10.5) return '10.5';
  return '';
}

/**
 * Totales a partir del formulario. El IVA sale siempre del porcentaje elegido: no se usan los importes
 * guardados, que quedan viejos apenas se toca el monto.
 */
export function computeTotals(form, ivaPercentage) {
  const { net_amount, other_charges, discount, apply_gross_income, gross_income_percentage } = form;
  return computeInvoiceTotals({
    net_amount, other_charges, discount, apply_gross_income, gross_income_percentage,
    iva_percentage: ivaPercentage,
  });
}

export const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });
export const formatMoney = (n) => money.format(n);
export const formatPct = (n) => `${String(n).replace('.', ',')} %`;

/**
 * Texto que escribe el usuario -> número canónico con punto ("1234.5").
 * Acepta coma decimal ("1.234,50" o "1234,5") y punto decimal ("1234.5").
 */
export function parseDecimalInput(text) {
  const clean = String(text).replace(/[\s$%]/g, '');
  if (clean.includes(',')) return clean.replace(/\./g, '').replace(',', '.');
  return clean;
}

export const DECIMAL_FORMATS = {
  money: new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  percent: new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
};

/** Número canónico -> texto para mostrar con el campo sin foco. Cero o vacío se muestra vacío. */
export function formatDecimalDisplay(value, kind = 'money') {
  const n = parseFloat(value);
  if (!Number.isFinite(n) || n === 0) return '';
  return DECIMAL_FORMATS[kind].format(n);
}

// ------------------------------------------------------------------ piezas

export function Card({ title, titleId, children, className = '', actions }) {
  return (
    <section aria-labelledby={titleId} className={`rounded-xl border border-gray-700 bg-gray-800 ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-4 border-b border-gray-700 px-5 py-3">
          <h2 id={titleId} className="text-sm font-semibold uppercase tracking-wide text-gray-400">{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

/** Label + control + ayuda + error, con los aria-* conectados. */
export function FormField({ id, label, required, hint, error, children, className = '' }) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const aria = {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': [errorId, hintId].filter(Boolean).join(' ') || undefined,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-300">
        {label} {required && <span className="text-red-400" aria-hidden="true">*</span>}
      </label>
      {children(aria)}
      {hint && !error && <p id={hintId} className="mt-1.5 text-sm text-gray-500">{hint}</p>}
      {error && <p id={errorId} className="mt-1.5 text-sm text-red-300">{error}</p>}
    </div>
  );
}

/**
 * Campo decimal: sin foco muestra el formato argentino ("125.000,00"); con
 * foco, el número para editar con coma decimal ("125000,00"). Guarda el valor
 * canónico con punto, el mismo que usaba el formulario.
 */
export function DecimalInput({ id, value, onChange, inputRef, kind = 'money', className = '', placeholder, ...aria }) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const shown = focused ? draft : formatDecimalDisplay(value, kind);
  return (
    <input
      id={id}
      ref={inputRef}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      onFocus={(e) => {
        const n = parseFloat(value);
        const hasValue = Number.isFinite(n) && n !== 0;
        setDraft(hasValue ? String(n).replace('.', ',') : '');
        setFocused(true);
        // Seleccionar el valor existente para reemplazarlo de un tirón. Si el campo
        // está vacío no hace falta, y seleccionar tarde pisaría lo que ya se tipeó.
        if (hasValue) {
          const input = e.target;
          requestAnimationFrame(() => {
            if (document.activeElement === input && input.selectionStart === input.selectionEnd) input.select();
          });
        }
      }}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(parseDecimalInput(e.target.value));
      }}
      placeholder={placeholder}
      className={`${inputClass} text-right tabular-nums ${className}`}
      {...aria}
    />
  );
}

const MONEY_SIZES = {
  md: { prefix: 'pl-3', input: 'pl-7' },
  tile: { prefix: 'pl-3.5 text-xl', input: 'h-14 pl-9 pr-3 text-2xl font-semibold' },
  lg: { prefix: 'pl-4 text-2xl', input: 'h-16 pl-10 pr-4 text-3xl font-semibold' },
};

export function MoneyInput({ size = 'md', placeholder = '0,00', inputClassName = '', ...props }) {
  const sz = MONEY_SIZES[size] || MONEY_SIZES.md;
  return (
    <div className="relative">
      <span className={`pointer-events-none absolute inset-y-0 left-0 flex items-center text-gray-500 ${sz.prefix}`} aria-hidden="true">
        $
      </span>
      <DecimalInput kind="money" placeholder={placeholder} className={`${sz.input} ${inputClassName}`} {...props} />
    </div>
  );
}

export function Segmented({ name, label, options, value, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-gray-600 bg-gray-900 p-0.5">
      {options.map((opt) => (
        <label key={opt.value} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
            className="peer sr-only"
          />
          <span className="block rounded-md px-3 py-1.5 text-sm text-gray-300 transition-colors hover:text-white peer-checked:bg-brand-700 peer-checked:font-semibold peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400">
            {opt.label}
          </span>
        </label>
      ))}
    </div>
  );
}

export function Switch({ id, checked, onChange, describedBy }) {
  // Todo el interruptor es la etiqueta de la casilla (oculta): un clic en la
  // pastilla la cambia, no sólo en el título del campo.
  return (
    <label className="relative inline-flex shrink-0 cursor-pointer">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={describedBy}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="h-6 w-11 rounded-full bg-gray-600 transition-colors peer-checked:bg-brand-600 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-gray-800"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"
      />
    </label>
  );
}

/** Renglón de impuesto: control a la izquierda, importe calculado a la derecha. */
export function TaxLine({ title, detail, detailTone = 'muted', detailId, control, amount }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
      <div className="min-w-[7rem] flex-1">
        <p className="font-medium text-gray-100">{title}</p>
        {detail && (
          <p id={detailId} className={`text-sm ${detailTone === 'warning' ? 'text-amber-300' : 'text-gray-500'}`}>{detail}</p>
        )}
      </div>
      <div>{control}</div>
      <p className={`w-36 text-right tabular-nums ${amount === 0 ? 'text-gray-500' : 'text-gray-100'}`}>{formatMoney(amount)}</p>
    </div>
  );
}

// Colores para fondo oscuro (PAYMENT_STATUS_COLORS depende del modo oscuro del
// sistema operativo; este editor es siempre oscuro).
export const STATUS_CHIP = {
  [PAYMENT_STATUS.PENDING]: 'bg-red-900/60 text-red-200',
  [PAYMENT_STATUS.PREPARED]: 'bg-amber-900/60 text-amber-200',
  [PAYMENT_STATUS.PAID]: 'bg-emerald-900/60 text-emerald-200',
};

export function StatusChip({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CHIP[status] || 'bg-gray-700 text-gray-200'}`}>
      {PAYMENT_STATUS_LABELS[status] || status}
    </span>
  );
}

export function DueDateText({ status }) {
  if (!status.dueDate) return <span className="text-gray-500">Sin vencimiento</span>;
  const date = formatDateDisplay(status.dueDate);
  if (status.status === 'paid') return <span className="text-gray-400">Vencía el {date}</span>;
  if (status.status === 'overdue') return <span className="text-red-300">Vencida hace {status.daysOverdue} días</span>;
  if (status.status === 'due_soon') return <span className="text-amber-300">Vence el {date}</span>;
  return <span className="text-gray-400">Vence el {date}</span>;
}

