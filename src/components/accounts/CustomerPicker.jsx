import React, { useId, useMemo, useRef, useState } from 'react';
import { PlusIcon, XMarkIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { Field, inputClass } from './fields';
import { Button } from '../ui/Button';
import { paymentConditionLabel } from './format';

const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const digits = (s) => String(s || '').replace(/\D/g, '');

export const MAX_SUGGESTIONS = 8;

/**
 * Clientes que coinciden con lo escrito, los mejores primero: código exacto,
 * nombre que empieza con el texto, código que empieza, nombre que lo contiene, CUIT.
 * Devuelve { items (hasta `limit`), total }.
 */
export function filterCustomers(customers, query, limit = MAX_SUGGESTIONS) {
  const q = normalize(query.trim());
  if (!q) return { items: customers.slice(0, limit), total: customers.length };
  const qDigits = digits(q);
  const scored = [];
  for (const c of customers) {
    const name = normalize(c.name);
    const code = String(c.code || '');
    let score = -1;
    if (code && code === q) score = 0;
    else if (name.startsWith(q)) score = 1;
    else if (code && qDigits === q && code.startsWith(q)) score = 2;
    else if (name.includes(q)) score = 3;
    else if (qDigits.length >= 3 && digits(c.cuit).includes(qDigits)) score = 4;
    if (score >= 0) scored.push([score, c]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'es'));
  return { items: scored.slice(0, limit).map(([, c]) => c), total: scored.length };
}

/** Lo escrito → valores iniciales del alta: un número va como código, el resto como nombre. */
export function draftFromQuery(query) {
  const q = String(query || '').trim();
  if (!q) return null;
  return /^\d+$/.test(q) ? { code: q } : { name: q };
}

const customerLabel = (c) => (c.code ? `${c.name} (${c.code})` : c.name);

/**
 * Buscador de cliente en un solo campo (combobox ARIA): al escribir se despliegan
 * las coincidencias; ↑/↓ recorren, Enter elige, Esc cierra la lista. La última
 * opción crea un cliente con lo escrito (`onNewCustomer(draft)`, el modal lo
 * maneja el padre). `value` es el id como string ('' si no hay cliente).
 */
export default function CustomerPicker({ id, customers, value, onChange, onNewCustomer, error, hint }) {
  const listId = useId();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selected = customers.find((c) => String(c.id) === value) || null;
  const { items, total } = useMemo(() => filterCustomers(customers, editing ? query : ''), [customers, query, editing]);
  const canCreate = Boolean(onNewCustomer);
  // Opciones navegables: los clientes y, al final, "Crear cliente".
  const optionCount = items.length + (canCreate ? 1 : 0);
  const shown = open && (optionCount > 0 || customers.length === 0);

  const text = editing ? query : selected ? customerLabel(selected) : query;

  const openList = () => {
    setActive(0);
    setOpen(true);
  };

  const choose = (customer) => {
    onChange(String(customer.id));
    setQuery('');
    setEditing(false);
    setOpen(false);
  };

  const create = () => {
    const draft = draftFromQuery(editing ? query : '');
    setOpen(false);
    setEditing(false);
    onNewCustomer?.(draft);
  };

  const pick = (index) => {
    if (index < items.length) choose(items[index]);
    else if (canCreate) create();
  };

  const clear = () => {
    onChange('');
    setQuery('');
    setEditing(true);
    openList();
    inputRef.current?.focus();
  };

  const onInputChange = (e) => {
    setQuery(e.target.value);
    setEditing(true);
    if (value) onChange(''); // escribir otra cosa deselecciona
    openList();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        if (!editing && selected) {
          setQuery('');
          setEditing(true);
        }
        openList();
        return;
      }
      setActive((i) => (optionCount ? (i + 1) % optionCount : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) setActive((i) => (optionCount ? (i - 1 + optionCount) % optionCount : 0));
    } else if (e.key === 'Enter') {
      if (open && optionCount) {
        e.preventDefault(); // no mandar el formulario
        pick(active);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        // Cierra la lista, no el modal (el modal escucha Esc en document).
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const optionId = (i) => `${listId}-opt-${i}`;
  const condition = selected ? paymentConditionLabel(selected) : undefined;
  const helpText =
    hint ?? (selected ? condition : editing && query.trim() ? 'Elegí un cliente de la lista o crealo.' : undefined);

  return (
    <Field id={id} label="Cliente" required error={error} hint={helpText}>
      {(aria) => (
        <div className="flex gap-2">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" aria-hidden="true" />
            <input
              ref={inputRef}
              id={id}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={shown}
              aria-controls={listId}
              aria-activedescendant={shown && optionCount ? optionId(active) : undefined}
              autoComplete="off"
              spellCheck={false}
              placeholder={customers.length ? 'Buscá por nombre, código o CUIT…' : 'Todavía no hay clientes'}
              value={text}
              onChange={onInputChange}
              onFocus={(e) => {
                if (!editing && !selected) openList();
                e.target.select();
              }}
              onClick={() => !open && openList()}
              onBlur={() => {
                setOpen(false);
                if (selected) setEditing(false);
              }}
              onKeyDown={onKeyDown}
              className={`${inputClass} pl-8 ${selected ? 'pr-9 font-medium' : ''}`}
              {...aria}
            />
            {selected && (
              <button
                type="button"
                onClick={clear}
                onMouseDown={(e) => e.preventDefault()}
                aria-label={`Quitar el cliente ${selected.name}`}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-white hover:bg-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
              >
                <XMarkIcon className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            <ul
              id={listId}
              role="listbox"
              aria-label="Clientes"
              hidden={!shown}
              className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto rounded border border-gray-600 bg-gray-800 shadow-xl py-1"
            >
              {items.map((c, i) => (
                <li
                  key={c.id}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()} // que el input no pierda el foco antes del clic
                  onClick={() => choose(c)}
                  onMouseEnter={() => setActive(i)}
                  className={`px-3 py-2 cursor-pointer ${i === active ? 'bg-gray-700' : ''}`}
                >
                  <span className="block font-medium text-gray-100">{c.name}</span>
                  <span className="block text-xs text-gray-400">
                    {[c.code && `Cód. ${c.code}`, paymentConditionLabel(c), c.cuit && `CUIT ${c.cuit}`].filter(Boolean).join(' · ')}
                  </span>
                </li>
              ))}
              {editing && query.trim() && items.length === 0 && (
                <li role="presentation" className="px-3 py-2 text-sm text-gray-400">Ningún cliente coincide con “{query.trim()}”.</li>
              )}
              {total > items.length && (
                <li role="presentation" className="px-3 py-1 text-xs text-gray-400">
                  {total - items.length} más: seguí escribiendo para acotar.
                </li>
              )}
              {canCreate && (
                <li
                  id={optionId(items.length)}
                  role="option"
                  aria-selected={active === items.length}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={create}
                  onMouseEnter={() => setActive(items.length)}
                  className={`px-3 py-2 cursor-pointer border-t border-gray-700 text-brand-300 inline-flex w-full items-center gap-2 ${
                    active === items.length ? 'bg-gray-700' : ''
                  }`}
                >
                  <PlusIcon className="w-4 h-4" aria-hidden="true" />
                  {editing && query.trim() ? `Crear cliente “${query.trim()}”` : 'Crear cliente nuevo'}
                </li>
              )}
            </ul>
          </div>
          {canCreate && (
            <Button
              variant="outline"
              onClick={() => onNewCustomer(draftFromQuery(editing ? query : ''))}
              aria-label="Nuevo cliente"
              title="Nuevo cliente"
              className="inline-flex items-center gap-1 whitespace-nowrap focus-visible:ring-brand-400"
            >
              <PlusIcon className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Nuevo</span>
            </Button>
          )}
        </div>
      )}
    </Field>
  );
}
