import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, CheckIcon, ChevronRightIcon, ExclamationTriangleIcon, PlusIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { useFocusTrap } from '../ui/useFocusTrap';
import { getCurrentDateString, formatDateDisplay } from '../../utils/dateTime';
import { getSupplierInvoices } from '../../services/api/suppliersApi';
import { computeInvoiceTotals } from '../../utils/invoiceCalculations';
import {
  FormField,
  MoneyInput,
  DecimalInput,
  Segmented,
  Switch,
  StatusChip,
  IVA_OPTIONS,
  DEFAULT_GROSS_INCOME_PCT,
  computeTotals,
  formatMoney,
  formatPct,
  inputClass,
  num,
} from './invoiceFormKit';

/**
 * Carga de facturas de proveedor, a pantalla completa y pensada para cargar
 * muchas seguidas con el teclado.
 *
 * - Buscador de proveedores con sugerencias (↑ ↓ y Enter). Mientras se navega,
 *   a la derecha aparecen las últimas boletas del proveedor resaltado, para
 *   saber si ya se cargó antes de tipear nada más.
 * - Al tipear el número avisa si ya hay una boleta con ese número.
 * - Atajos: Enter pasa al campo siguiente, Ctrl+Enter guarda y carga otra,
 *   Ctrl+S guarda y cierra, Ctrl+Shift+Enter guarda como pagada, Esc cierra.
 *
 * Contrato con la vista: `onSave(invoiceData, newSupplierName)` devuelve true
 * si guardó. `invoiceData` tiene la misma forma que antes del rediseño.
 */

const RECENT_SHOWN = 8;
const RECENT_FETCHED = 30; // el aviso de número repetido mira más boletas de las que se muestran
const PREVIEW_DELAY_MS = 150;

const EMPTY_AMOUNTS = { invoice_number: '', net_amount: '', discount: '', other_charges: '' };

const normalizeText = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/** "0000-00012345" y "12345" son el mismo número. */
export const normalizeInvoiceNumber = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');

/** Proveedores que coinciden con lo tipeado: primero los que empiezan igual, después palabra, después contiene. */
export function rankSuppliers(suppliers, query) {
  const q = normalizeText(query);
  if (!q) return [];
  const scored = [];
  for (const s of suppliers) {
    const name = normalizeText(s.name);
    const idx = name.indexOf(q);
    if (idx === -1) continue;
    const score = idx === 0 ? 0 : name.includes(` ${q}`) ? 1 : 2;
    scored.push({ s, score });
  }
  return scored.sort((a, b) => a.score - b.score || a.s.name.localeCompare(b.s.name, 'es')).map((x) => x.s);
}

/** Parte el nombre para resaltar la coincidencia (sin tildes, pero mostrando el original). */
function Highlight({ text, query }) {
  const q = normalizeText(query);
  const idx = normalizeText(text).indexOf(q);
  if (!q || idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-sm bg-brand-500/30 text-inherit">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

const shortDate = (d) => (d ? formatDateDisplay(d, { year: '2-digit' }) : '');
/** created_at de MySQL ("2026-11-28 14:05:00") -> "28/11 14:05". */
function loadedAt(createdAt) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(createdAt || ''));
  return m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : '';
}

// ------------------------------------------------------------------ historial

/**
 * Últimas boletas cargadas de un proveedor, con caché por proveedor (navegar
 * la lista ida y vuelta no repite pedidos) y descarte de respuestas viejas.
 */
function useRecentInvoices(supplierId, { delay = 0 } = {}) {
  const cache = useRef(new Map());
  const [state, setState] = useState({ supplierId: null, invoices: [], loading: false, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!supplierId) {
      setState({ supplierId: null, invoices: [], loading: false, error: null });
      return undefined;
    }
    const key = String(supplierId);
    if (cache.current.has(key)) {
      setState({ supplierId: key, invoices: cache.current.get(key), loading: false, error: null });
      return undefined;
    }
    let cancelled = false;
    setState((prev) => ({ supplierId: key, invoices: prev.supplierId === key ? prev.invoices : [], loading: true, error: null }));
    const timer = setTimeout(async () => {
      const { data, error } = await getSupplierInvoices({ supplierId: key, limit: RECENT_FETCHED });
      if (cancelled) return;
      if (!error) cache.current.set(key, data);
      setState({ supplierId: key, invoices: error ? [] : data, loading: false, error });
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [supplierId, delay, version]);

  const invalidate = useCallback((id) => {
    cache.current.delete(String(id));
    setVersion((v) => v + 1);
  }, []);

  return { ...state, invalidate };
}

/**
 * Una boleta ya guardada: el neto (sin IVA, IIBB, otros cargos ni descuento) y el total final, con la misma fórmula que el listado de
 * facturas: neto + IVA + IIBB + otros cargos, menos el
 * descuento (porcentaje sobre ese subtotal).
 */
export function invoiceBreakdown(inv) {
  const { net, total } = computeInvoiceTotals(inv);
  return { net, total };
}

function PartLine({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-gray-400">{label}</dt>
      <dd className={`tabular-nums ${value < 0 ? 'text-red-300' : 'text-gray-200'}`}>{formatMoney(value)}</dd>
    </div>
  );
}

function RecentInvoices({ title, isPreview, isNewSupplier, hasSupplier, state, duplicateIds, justSavedNumber, className = '' }) {
  const shown = state.invoices.slice(0, RECENT_SHOWN);
  const titleId = useId(); // se renderiza dos veces (celular y escritorio): un id por instancia
  const ready = hasSupplier && !state.loading && !state.error && shown.length > 0;
  return (
    <section aria-labelledby={titleId} className={`flex min-h-0 flex-col rounded-xl border border-gray-700 bg-gray-800 ${className}`}>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-700 px-4 py-2.5">
        <h2 id={titleId} className="truncate text-sm font-semibold uppercase tracking-wide text-gray-400">{title}</h2>
        {isPreview && <span className="whitespace-nowrap rounded-full bg-gray-700 px-2 py-0.5 text-xs text-gray-300">Vista previa</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        {!hasSupplier && !isNewSupplier && (
          <p className="py-1 text-sm text-gray-500">Buscá un proveedor para ver sus últimas boletas y saber si ya está cargada.</p>
        )}
        {isNewSupplier && <p className="py-1 text-sm text-gray-500">Proveedor nuevo: todavía no tiene boletas cargadas.</p>}
        {hasSupplier && state.loading && (
          <ul className="space-y-2 py-1" aria-busy="true" aria-label="Cargando boletas">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-16 animate-pulse rounded-lg bg-gray-700/50" />
            ))}
          </ul>
        )}
        {hasSupplier && !state.loading && state.error && (
          <p className="py-1 text-sm text-red-300">No se pudieron traer las boletas de este proveedor.</p>
        )}
        {hasSupplier && !state.loading && !state.error && shown.length === 0 && (
          <p className="py-1 text-sm text-gray-500">Todavía no hay boletas cargadas de este proveedor.</p>
        )}
        {ready && (
          <ul className="-mx-2 divide-y divide-gray-700/60">
            {shown.map((inv) => {
              const dup = duplicateIds.has(inv.id);
              const fresh = justSavedNumber && normalizeInvoiceNumber(inv.invoice_number) === justSavedNumber;
              const b = invoiceBreakdown(inv);
              return (
                <li
                  key={inv.id}
                  className={`rounded-lg px-2 py-2 ${dup ? 'bg-amber-500/10 ring-1 ring-inset ring-amber-500/40' : fresh ? 'bg-emerald-500/10' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium tabular-nums text-gray-100">
                        Nº {inv.invoice_number || '—'}
                        {dup && <span className="text-xs font-semibold text-amber-300">Mismo número</span>}
                        {fresh && !dup && <span className="text-xs font-semibold text-emerald-300">Recién cargada</span>}
                      </p>
                      <p className="text-xs text-gray-500">
                        {shortDate(inv.invoice_date)}
                        {inv.created_at && ` · cargada ${loadedAt(inv.created_at)}`}
                      </p>
                    </div>
                    <StatusChip status={inv.payment_status} />
                  </div>
                  <dl className="mt-1.5 space-y-0.5 text-xs">
                    <PartLine label="Neto" value={b.net} />
                    <div className="flex items-center justify-between gap-3 pt-0.5 text-sm">
                      <dt className="text-gray-300">Total</dt>
                      <dd className={`font-semibold tabular-nums ${b.total < 0 ? 'text-red-300' : 'text-white'}`}>{formatMoney(b.total)}</dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
        {ready && (
          <p className="pt-2 text-xs text-gray-500">
            Neto: sin impuestos ni descuentos. Últimas {shown.length} cargadas
            {state.invoices.length > RECENT_SHOWN ? ` de ${state.invoices.length} revisadas` : ''}.
          </p>
        )}
      </div>
    </section>
  );
}

/** Ficha del monto neto, más grande que el resto de los campos. */
function AmountTile({ id, label, sublabel, inputRef, value, onChange, error, errorId, onKeyDown, aria }) {
  return (
    <div className="relative overflow-hidden rounded-lg bg-gray-900/60 p-3 pl-4" onKeyDown={onKeyDown}>
      <span className="absolute inset-y-0 left-0 w-1 bg-sky-400" aria-hidden="true" />
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-sky-300">{label}</span>
        <span className="text-xs text-gray-500">{sublabel}</span>
      </label>
      <MoneyInput id={id} inputRef={inputRef} size="tile" value={value} onChange={onChange} inputClassName="border-sky-500/50 focus-visible:ring-sky-400" {...aria} />
      {error && <p id={errorId} className="mt-1.5 text-sm text-red-300">{error}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ buscador

function SupplierCombobox({ id, suppliers, value, onChange, onHighlight, onPicked, inputRef, aria }) {
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const matches = useMemo(() => rankSuppliers(suppliers, value.name), [suppliers, value.name]);
  const exact = matches.find((s) => normalizeText(s.name) === normalizeText(value.name));
  const canCreate = value.name.trim() && !exact;
  const options = useMemo(
    () => [...matches.map((s) => ({ kind: 'supplier', supplier: s })), ...(canCreate ? [{ kind: 'create', name: value.name.trim() }] : [])],
    [matches, canCreate, value.name]
  );
  const showList = open && value.name.trim() !== '' && options.length > 0;

  useEffect(() => {
    const opt = showList ? options[active] : null;
    onHighlight(opt?.kind === 'supplier' ? opt.supplier : null);
    // onHighlight es estable (useCallback en el padre).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, showList, options]);

  const pick = (opt) => {
    if (!opt) return;
    if (opt.kind === 'supplier') onChange({ id: opt.supplier.id, name: opt.supplier.name }, opt.supplier);
    else onChange({ id: '', name: opt.name }, null);
    setOpen(false);
    setActive(-1);
    onPicked();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (showList && active >= 0) pick(options[active]);
      else if (showList && matches.length === 1) pick(options[0]);
      else if (exact && !value.id) pick({ kind: 'supplier', supplier: exact });
      else if (value.name.trim()) {
        setOpen(false);
        onPicked();
      }
    } else if (e.key === 'Escape' && showList) {
      e.stopPropagation(); // Esc cierra la lista, no la pantalla
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="relative">
      <input
        id={id}
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value.name}
        onChange={(e) => {
          onChange({ id: '', name: e.target.value }, null);
          setOpen(true);
          setActive(e.target.value.trim() ? 0 : -1);
        }}
        onFocus={() => value.name && !value.id && setOpen(true)}
        onBlur={() => {
          setOpen(false);
          // Si lo tipeado es exactamente un proveedor, se elige solo.
          if (!value.id && exact) onChange({ id: exact.id, name: exact.name }, exact);
        }}
        onKeyDown={onKeyDown}
        placeholder="Escribí para buscar…"
        className={`${inputClass} h-11`}
        {...aria}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Proveedores"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-gray-600 bg-gray-800 py-1 shadow-2xl"
        >
          {options.map((opt, i) => (
            <li
              key={opt.kind === 'supplier' ? opt.supplier.id : 'create'}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(opt)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === active ? 'bg-brand-700/40 text-white' : 'text-gray-200'}`}
            >
              {opt.kind === 'supplier' ? (
                <>
                  <span className="truncate"><Highlight text={opt.supplier.name} query={value.name} /></span>
                  {num(opt.supplier.discount) > 0 && (
                    <span className="shrink-0 text-xs text-gray-400">Desc. {formatPct(num(opt.supplier.discount))}</span>
                  )}
                </>
              ) : (
                <span className="flex items-center gap-2 text-brand-300">
                  <PlusIcon className="h-4 w-4" aria-hidden="true" />
                  Crear proveedor «{opt.name}»
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Kbd({ children }) {
  return (
    <kbd className="rounded border border-gray-600 bg-gray-900 px-1.5 py-0.5 font-sans text-[11px] text-gray-300">{children}</kbd>
  );
}

// ------------------------------------------------------------------ formulario

const QuickInvoiceForm = ({ suppliers = [], onSave, onClose, loading = false, lastInvoiceData = null }) => {
  const containerRef = useRef(null);
  const headingId = useId();
  const refs = {
    supplier: useRef(null),
    invoice_number: useRef(null),
    invoice_date: useRef(null),
    net: useRef(null),
    iva: useRef(null),
    iibb: useRef(null),
    other: useRef(null),
    discount: useRef(null),
    saveNew: useRef(null),
  };

  const [supplier, setSupplier] = useState({
    id: lastInvoiceData?.supplier_id || '',
    name: lastInvoiceData?.supplier_name || '',
  });
  const [form, setForm] = useState({
    ...EMPTY_AMOUNTS,
    invoice_date: getCurrentDateString(),
    iva_percentage: lastInvoiceData?.iva_percentage != null ? String(num(lastInvoiceData.iva_percentage) || '') : '21',
    apply_gross_income: Boolean(lastInvoiceData?.apply_gross_income),
  });
  const [errors, setErrors] = useState({});
  const [highlighted, setHighlighted] = useState(null);
  const [savedCount, setSavedCount] = useState(0);
  const [toast, setToast] = useState('');
  const [justSavedNumber, setJustSavedNumber] = useState('');

  const ivaPct = form.iva_percentage === '0' ? '' : form.iva_percentage;
  const totals = computeTotals({ ...form, gross_income_percentage: DEFAULT_GROSS_INCOME_PCT }, ivaPct);
  const selectedSupplier = suppliers.find((s) => String(s.id) === String(supplier.id)) || null;
  const isNewSupplier = !supplier.id && supplier.name.trim() !== '';

  // El historial muestra el proveedor resaltado en la lista (vista previa) o el elegido.
  const historySupplier = highlighted || selectedSupplier;
  const isPreview = Boolean(highlighted) && String(highlighted.id) !== String(supplier.id);
  const recent = useRecentInvoices(historySupplier?.id, { delay: isPreview ? PREVIEW_DELAY_MS : 0 });

  const typedNumber = normalizeInvoiceNumber(form.invoice_number);
  const duplicates = useMemo(() => {
    if (!typedNumber || isPreview || !selectedSupplier || String(recent.supplierId) !== String(selectedSupplier.id)) return [];
    return recent.invoices.filter((inv) => normalizeInvoiceNumber(inv.invoice_number) === typedNumber);
  }, [typedNumber, isPreview, selectedSupplier, recent.supplierId, recent.invoices]);
  const duplicateIds = useMemo(() => new Set(duplicates.map((d) => d.id)), [duplicates]);

  const isDirty = Boolean(form.invoice_number || num(form.net_amount) || num(form.other_charges));

  const onHighlight = useCallback((s) => setHighlighted(s), []);

  // Orden del Enter: cada campo pasa al siguiente; el último lleva al botón de guardar.
  const order = ['supplier', 'invoice_number', 'invoice_date', 'net', 'iva', 'iibb', 'other', 'discount', 'saveNew'];
  const focusNext = (from) => {
    const next = refs[order[order.indexOf(from) + 1]];
    const el = next?.current;
    if (!el) return;
    // En un grupo de radios, el foco va al seleccionado.
    const target = el.querySelector?.('input[type="radio"]:checked') || el.querySelector?.('input') || el;
    target.focus();
    target.select?.();
  };
  const enterToNext = (from) => (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      focusNext(from);
    }
  };

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const { [field]: _, ...rest } = prev;
      if (field.endsWith('_amount')) delete rest.amount;
      return rest;
    });
  };

  const handleSupplierChange = (next, supplierObj) => {
    setSupplier(next);
    setErrors(({ supplier: _, ...rest }) => rest);
    if (supplierObj) {
      setHighlighted(null);
      // Descuento habitual del proveedor (se puede cambiar).
      setForm((prev) => ({ ...prev, discount: num(supplierObj.discount) > 0 ? String(supplierObj.discount) : '' }));
    }
  };

  const validate = () => {
    const next = {};
    if (!supplier.name.trim()) next.supplier = 'Elegí o escribí el proveedor';
    if (!form.invoice_number.trim()) next.invoice_number = 'Ingresá el número de la factura';
    if (totals.net === 0) next.amount = 'Ingresá el monto (negativo si es nota de crédito)';
    setErrors(next);
    const first = ['supplier', 'invoice_number', 'amount'].find((k) => next[k]);
    if (first) {
      const ref = { supplier: refs.supplier, invoice_number: refs.invoice_number, amount: refs.net }[first];
      setTimeout(() => ref.current?.focus(), 0);
      return false;
    }
    return true;
  };

  const buildInvoice = (paid) => ({
    supplier_id: supplier.id,
    supplier_name: supplier.name.trim(),
    invoice_number: form.invoice_number.trim(),
    invoice_date: form.invoice_date,
    net_amount: totals.net,
    iva_percentage: num(ivaPct),
    iva_amount: totals.iva,
    apply_gross_income: form.apply_gross_income,
    gross_income_percentage: DEFAULT_GROSS_INCOME_PCT,
    discount: totals.discountPct,
    other_charges: totals.otherCharges,
    notes: '',
    payment_status: paid ? 'Pagado' : 'A pagar',
    ...(paid && { payment_date: form.invoice_date || null }),
  });

  const save = async (mode) => {
    if (loading || !validate()) return;
    const invoice = buildInvoice(mode === 'paid');
    const ok = await onSave(invoice, supplier.id ? null : supplier.name.trim());
    if (!ok) return;
    if (mode === 'new') {
      setSavedCount((c) => c + 1);
      setToast(`Factura Nº ${invoice.invoice_number} de ${invoice.supplier_name} guardada.`);
      setJustSavedNumber(normalizeInvoiceNumber(invoice.invoice_number));
      if (supplier.id) recent.invalidate(supplier.id);
      setForm((prev) => ({ ...prev, ...EMPTY_AMOUNTS }));
      setErrors({});
      setTimeout(() => {
        refs.supplier.current?.focus();
        refs.supplier.current?.select();
      }, 0);
    } else {
      onClose();
    }
  };

  const requestClose = () => {
    if (loading) return;
    if (isDirty && !window.confirm('La factura que estás cargando no se guardó. ¿Querés salir igual?')) return;
    onClose();
  };

  useFocusTrap(containerRef, { onEscape: requestClose, initialFocusRef: refs.supplier });

  // Atajos globales. El ref evita re-suscribir en cada tecla.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        saveRef.current(e.shiftKey ? 'paid' : 'new');
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current('close');
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const historyTitle = historySupplier ? `Últimas boletas · ${historySupplier.name}` : 'Últimas boletas';
  const historyProps = {
    title: historyTitle,
    isPreview,
    isNewSupplier: isNewSupplier && !highlighted,
    hasSupplier: Boolean(historySupplier),
    state: recent,
    duplicateIds,
    justSavedNumber: isPreview ? '' : justSavedNumber,
  };

  const grossIncomeDetail = !form.apply_gross_income
    ? 'Sin retención'
    : totals.net === 0
      ? 'No suma: falta el monto neto'
      : `${formatPct(DEFAULT_GROSS_INCOME_PCT)} sobre el neto`;

  const supplierHint = selectedSupplier
    ? `Plazo ${selectedSupplier.payment_term_days ?? 30} días${num(selectedSupplier.discount) > 0 ? ` · Descuento habitual ${formatPct(num(selectedSupplier.discount))}` : ''}`
    : isNewSupplier && !highlighted
      ? `Se va a crear «${supplier.name.trim()}» al guardar`
      : 'Escribí para buscar; ↑ ↓ y Enter para elegir';

  const breakdown = [
    ['Monto neto', totals.net, 'text-sky-300'],
    [`IVA ${formatPct(totals.ivaPct)}`, totals.iva],
    [`IIBB ${formatPct(DEFAULT_GROSS_INCOME_PCT)}`, totals.grossIncome],
    ['Otros cargos', totals.otherCharges],
  ].filter(([, v]) => v !== 0);

  return (
    <div ref={containerRef} role="dialog" aria-modal="true" aria-labelledby={headingId} className="fixed inset-0 z-50 flex flex-col bg-gray-900 text-gray-100">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save('new');
        }}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* ------------------------------------------------ barra superior */}
        <header className="flex shrink-0 items-center gap-3 border-b border-gray-800 px-4 py-2.5 sm:px-6">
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
              <li aria-current="page" className="font-medium text-gray-100">
                <h1 id={headingId} className="inline">Cargar facturas</h1>
              </li>
            </ol>
          </nav>
          {savedCount > 0 && (
            <span className="hidden rounded-full bg-emerald-900/50 px-2.5 py-0.5 text-xs font-semibold text-emerald-200 md:inline">
              {savedCount === 1 ? '1 cargada' : `${savedCount} cargadas`} en esta sesión
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => save('paid')} disabled={loading} className="hidden lg:inline-block" title="Ctrl+Shift+Enter">
              Guardar como pagada
            </Button>
            <Button type="button" variant="outline" onClick={() => save('close')} disabled={loading} className="hidden sm:inline-block" title="Ctrl+S">
              Guardar y cerrar
            </Button>
            <Button ref={refs.saveNew} type="submit" variant="primary" disabled={loading} aria-busy={loading || undefined} title="Ctrl+Enter">
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon className="h-4 w-4" aria-hidden="true" />
                {loading ? 'Guardando…' : 'Guardar y cargar otra'}
              </span>
            </Button>
          </div>
        </header>

        <div role="status" aria-live="polite" className="sr-only">{toast}</div>
        {toast && (
          <div className="pointer-events-none fixed left-1/2 top-14 z-10 -translate-x-1/2 rounded-lg border border-emerald-500/40 bg-emerald-900/90 px-4 py-2 text-sm text-emerald-100 shadow-lg" aria-hidden="true">
            ✓ {toast}
          </div>
        )}

        {/* ------------------------------------------------ contenido: en escritorio entra sin scroll */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-4 pb-28 sm:px-6 lg:h-full lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5 lg:pb-4">
            <div className="flex min-h-0 flex-col gap-4">
              <section aria-labelledby="quick-form-title" className="rounded-xl border border-gray-700 bg-gray-800">
                {/* Comprobante */}
                <div className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 id="quick-form-title" className="text-sm font-semibold uppercase tracking-wide text-gray-400">Comprobante</h2>
                  </div>
                  <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                    <FormField id="quick-supplier" label="Proveedor" required error={errors.supplier} hint={supplierHint}>
                      {(aria) => (
                        <SupplierCombobox
                          id="quick-supplier"
                          suppliers={suppliers}
                          value={supplier}
                          onChange={handleSupplierChange}
                          onHighlight={onHighlight}
                          onPicked={() => setTimeout(() => focusNext('supplier'), 0)}
                          inputRef={refs.supplier}
                          aria={aria}
                        />
                      )}
                    </FormField>
                    <FormField id="quick-number" label="Número" required error={errors.invoice_number}>
                      {(aria) => (
                        <input
                          id="quick-number"
                          ref={refs.invoice_number}
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          value={form.invoice_number}
                          onChange={(e) => setField('invoice_number', e.target.value)}
                          onKeyDown={enterToNext('invoice_number')}
                          placeholder="Ej: 00001234"
                          className={`${inputClass} h-11 tabular-nums`}
                          {...aria}
                          aria-describedby={[aria['aria-describedby'], duplicates.length ? 'quick-number-dup' : null].filter(Boolean).join(' ') || undefined}
                        />
                      )}
                    </FormField>
                    <FormField id="quick-date" label="Fecha">
                      {(aria) => (
                        <input
                          id="quick-date"
                          ref={refs.invoice_date}
                          type="date"
                          value={form.invoice_date}
                          onChange={(e) => setField('invoice_date', e.target.value)}
                          onKeyDown={enterToNext('invoice_date')}
                          className={`${inputClass} h-11`}
                          {...aria}
                        />
                      )}
                    </FormField>
                  </div>
                  {duplicates.length > 0 && (
                    <div id="quick-number-dup" role="alert" className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
                      <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
                      <p>
                        <span className="font-semibold">Esta boleta ya parece cargada:</span> Nº {duplicates[0].invoice_number} del{' '}
                        {formatDateDisplay(duplicates[0].invoice_date)} por {formatMoney(num(duplicates[0].total_amount))}.
                        {duplicates.length > 1 && ` (y ${duplicates.length - 1} más con el mismo número)`} Revisá antes de guardar.
                      </p>
                    </div>
                  )}
                </div>

                {/* En pantallas chicas el historial va acá, debajo del proveedor. */}
                <div className="px-4 pb-4 lg:hidden">
                  <RecentInvoices {...historyProps} className="max-h-[28rem]" />
                </div>

                {/* Importes */}
                <div className="space-y-4 border-t border-gray-700 p-4">
                  <AmountTile
                    id="quick-net"
                    label="Monto neto"
                    sublabel="Sin IVA"
                    inputRef={refs.net}
                    value={form.net_amount}
                    onChange={(v) => setField('net_amount', v)}
                    onKeyDown={enterToNext('net')}
                    error={errors.amount}
                    errorId="quick-net-error"
                    aria={{
                      'aria-invalid': errors.amount ? true : undefined,
                      'aria-describedby': errors.amount ? 'quick-net-error' : undefined,
                    }}
                  />
                  <p className="-mt-2 text-xs text-gray-500">Para una nota de crédito, cargá el monto en negativo.</p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <span id="quick-iva-label" className="text-sm font-medium text-gray-300">IVA</span>
                        <span className={`text-sm tabular-nums ${totals.iva ? 'text-gray-100' : 'text-gray-500'}`}>{formatMoney(totals.iva)}</span>
                      </div>
                      <div ref={refs.iva} onKeyDown={enterToNext('iva')}>
                        <Segmented name="quick-iva" label="IVA" options={IVA_OPTIONS} value={ivaPct} onChange={(v) => setField('iva_percentage', v)} />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <label htmlFor="quick-iibb" className="cursor-pointer text-sm font-medium text-gray-300">Retención de IIBB</label>
                        <span className={`text-sm tabular-nums ${totals.grossIncome ? 'text-gray-100' : 'text-gray-500'}`}>{formatMoney(totals.grossIncome)}</span>
                      </div>
                      <div className="flex h-[2.375rem] items-center gap-3" ref={refs.iibb} onKeyDown={enterToNext('iibb')}>
                        <Switch id="quick-iibb" checked={form.apply_gross_income} onChange={(v) => setField('apply_gross_income', v)} describedBy="quick-iibb-detail" />
                        <span id="quick-iibb-detail" className={`text-sm ${form.apply_gross_income && totals.net === 0 ? 'text-amber-300' : 'text-gray-500'}`}>
                          {grossIncomeDetail}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="quick-other" label="Otros cargos">
                      {(aria) => (
                        <div onKeyDown={enterToNext('other')}>
                          <MoneyInput id="quick-other" inputRef={refs.other} value={form.other_charges} onChange={(v) => setField('other_charges', v)} {...aria} />
                        </div>
                      )}
                    </FormField>
                    <FormField id="quick-discount" label="Descuento">
                      {(aria) => (
                        <div className="relative" onKeyDown={enterToNext('discount')}>
                          <DecimalInput id="quick-discount" inputRef={refs.discount} kind="percent" value={form.discount} onChange={(v) => setField('discount', v)} placeholder="0" className="pr-8" {...aria} />
                          <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-gray-500" aria-hidden="true">%</span>
                        </div>
                      )}
                    </FormField>
                  </div>
                </div>
              </section>

              {/* En pantallas chicas la barra no tiene lugar para todas las acciones. */}
              <div className="grid gap-2 sm:grid-cols-2 lg:hidden">
                <Button type="button" variant="outline" onClick={() => save('close')} disabled={loading} className="sm:hidden">
                  Guardar y cerrar
                </Button>
                <Button type="button" variant="outline" onClick={() => save('paid')} disabled={loading}>
                  Guardar como pagada
                </Button>
              </div>

              <ul aria-label="Atajos de teclado" className="mt-auto hidden flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500 lg:flex">
                <li><Kbd>Enter</Kbd> campo siguiente</li>
                <li><Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> guardar y cargar otra</li>
                <li><Kbd>Ctrl</Kbd>+<Kbd>S</Kbd> guardar y cerrar</li>
                <li><Kbd>Ctrl</Kbd>+<Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> guardar como pagada</li>
                <li><Kbd>Esc</Kbd> salir</li>
              </ul>
            </div>

            {/* ---------------------------------------- columna lateral */}
            <aside className="flex min-h-0 flex-col gap-4 lg:h-full" aria-label="Historial y total">
              <RecentInvoices {...historyProps} className="hidden min-h-[10rem] flex-initial lg:flex" />

              <section aria-labelledby="quick-total-title" className="shrink-0 rounded-xl border border-gray-700 bg-gray-800 p-4">
                <h2 id="quick-total-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">Total</h2>
                <dl className="space-y-1 text-sm">
                  {breakdown.map(([label, v, tone]) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt className={tone || 'text-gray-400'}>{label}</dt>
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
                <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-gray-700 pt-3">
                  <span className="font-semibold">Total</span>
                  <span className={`text-3xl font-bold tabular-nums ${totals.total < 0 ? 'text-red-300' : 'text-white'}`}>{formatMoney(totals.total)}</span>
                </div>
              </section>
            </aside>
          </div>
        </main>

        {/* Total fijo abajo en pantallas chicas */}
        <div className="fixed inset-x-0 bottom-0 flex items-center justify-between gap-4 border-t border-gray-800 bg-gray-900/95 px-4 py-3 lg:hidden" aria-hidden="true">
          <span className="text-sm text-gray-400">Total</span>
          <span className={`text-xl font-bold tabular-nums ${totals.total < 0 ? 'text-red-300' : 'text-white'}`}>{formatMoney(totals.total)}</span>
        </div>
      </form>
    </div>
  );
};

export default QuickInvoiceForm;
