import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PlusIcon, TrashIcon, CheckCircleIcon, ChevronLeftIcon, ChevronRightIcon, Cog6ToothIcon, PencilIcon, CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { FIXED_EXPENSE_CATEGORIES } from '../../services/dailyTransactionsApi';
import { useFixedExpenseQuickEntry } from '../../hooks/useFixedExpenseQuickEntry';
import { formatCurrency } from '../../utils/salary';
import { formatDateDisplay } from '../../utils/dateTime';

const adHocCategoryOptions = Object.entries(FIXED_EXPENSE_CATEGORIES).map(([value, label]) => ({ value, label }));

const periodLabel = ({ year, month }) => {
  const label = new Date(year, month - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const hasAmount = (value) => value !== '' && value !== null && !isNaN(parseFloat(value)) && parseFloat(value) > 0;

function daysAgo(dateString) {
  if (!dateString) return null;
  const then = new Date(`${dateString}T00:00:00`);
  const now = new Date();
  const diff = Math.round((now - then) / (1000 * 60 * 60 * 24));
  if (diff <= 0) return 'hoy';
  if (diff === 1) return 'hace 1d';
  return `hace ${diff}d`;
}

function SavedRow({ row, isEditing, editValue, editSaving, editErrorHere, onStartEdit, onEditValueChange, onConfirmEdit, onCancelEdit }) {
  return (
    <div className="grid grid-cols-[1.5rem_1fr_11rem] sm:grid-cols-[1.5rem_1fr_11rem_11rem] items-center gap-3 py-2 px-1 -mx-1 rounded">
      <CheckCircleIcon className="w-5 h-5 text-emerald-500" aria-label="Ya cargado" />

      <span className="text-sm text-gray-200 truncate">{row.label}</span>

      <span className="hidden sm:block text-xs text-gray-500 tabular-nums truncate">
        {row.saved?.date ? `Cargado ${daysAgo(row.saved.date)}` : ''}
      </span>

      {isEditing ? (
        <div className="flex items-center gap-1">
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={editValue}
            onChange={(e) => onEditValueChange(e.target.value)}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); onConfirmEdit(); }
              if (e.key === 'Escape') { e.preventDefault(); onCancelEdit(); }
            }}
            className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-right font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          />
          <button
            type="button"
            aria-label="Confirmar edición"
            onClick={onConfirmEdit}
            disabled={editSaving}
            className="p-1 rounded text-emerald-400 hover:text-emerald-300 hover:bg-gray-700 disabled:opacity-40"
          >
            <CheckIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Cancelar edición"
            onClick={onCancelEdit}
            disabled={editSaving}
            className="p-1 rounded text-gray-400 hover:text-gray-200 hover:bg-gray-700 disabled:opacity-40"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-1.5">
          <span className="text-sm font-mono text-gray-200 tabular-nums">{formatCurrency(row.saved.amount)}</span>
          <button
            type="button"
            aria-label={`Editar ${row.label}`}
            onClick={onStartEdit}
            className="p-1 rounded text-blue-400 hover:text-blue-300 hover:bg-gray-700"
          >
            <PencilIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {editErrorHere && (
        <p className="col-span-full text-xs text-red-400 -mt-1">{editErrorHere}</p>
      )}
    </div>
  );
}

function Row({ row, index, inputRef, onAmountChange, onEnter }) {
  const filled = hasAmount(row.amount);
  return (
    <div
      className={`grid grid-cols-[1.5rem_1fr_9rem] sm:grid-cols-[1.5rem_1fr_11rem_9rem] items-center gap-3 py-2 px-1 -mx-1 rounded transition-colors ${
        filled ? 'bg-brand-500/5' : ''
      }`}
    >
      <div className="h-5 w-5 flex items-center justify-center">
        {filled && <CheckCircleIcon className="w-4 h-4 text-brand-400" />}
      </div>

      <span className={`text-sm truncate ${filled ? 'text-gray-100' : 'text-gray-300'}`}>{row.label}</span>

      <span className="hidden sm:block text-xs text-gray-500 tabular-nums truncate">
        {row.hint ? `${formatCurrency(row.hint.amount)} · ${daysAgo(row.hint.date)}` : '—'}
      </span>

      <input
        ref={inputRef}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        placeholder={row.hint ? formatCurrency(row.hint.amount).replace('$', '') : '0,00'}
        value={row.amount}
        onChange={(e) => onAmountChange(row.id, e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onEnter(index);
          }
        }}
        className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-right font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      />
    </div>
  );
}

export default function FixedExpenseQuickEntry({ onManageItems }) {
  const {
    period,
    goToPreviousPeriod,
    goToNextPeriod,
    goToCurrentPeriod,
    isCurrentPeriod,
    paymentDate,
    setPaymentDate,
    groups,
    rows,
    loadedCount,
    loadedTotal,
    totalTemplateCount,
    setAmount,
    updateSavedAmount,
    editSaving,
    editError,
    adHocItems,
    addAdHocItem,
    updateAdHocItem,
    removeAdHocItem,
    loading,
    saving,
    saveError,
    lastSavedAt,
    pendingCount,
    total,
    saveAll,
  } = useFixedExpenseQuickEntry();

  const [showSuccess, setShowSuccess] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const inputRefs = useRef([]);
  const adHocDescRefs = useRef({});

  const startEdit = (row) => {
    setEditingId(row.id);
    setEditDraft(String(row.saved.amount));
  };

  const cancelEdit = () => setEditingId(null);

  const confirmEdit = async () => {
    const result = await updateSavedAmount(editingId, editDraft);
    if (result?.success) setEditingId(null);
  };

  useEffect(() => {
    if (!lastSavedAt) return;
    setShowSuccess(true);
    const t = setTimeout(() => setShowSuccess(false), 4000);
    return () => clearTimeout(t);
  }, [lastSavedAt]);

  const groupedRows = useMemo(() => {
    let flatIndex = -1;
    return groups.map((group) => ({
      ...group,
      rows: rows
        .filter((r) => r.group === group.id)
        .map((r) => ({ row: r, index: ++flatIndex })),
    })).filter((g) => g.rows.length > 0);
  }, [groups, rows]);

  const focusInput = (index) => {
    // Salta las filas ya cargadas (no tienen input registrado en inputRefs)
    // para ir directo al próximo campo editable, no al siguiente índice.
    for (let i = index + 1; i < inputRefs.current.length; i++) {
      const next = inputRefs.current[i];
      if (next) {
        next.focus();
        return;
      }
    }
    const firstAdHoc = Object.values(adHocDescRefs.current)[0];
    if (firstAdHoc) firstAdHoc.focus();
  };

  const handleSave = async () => {
    await saveAll();
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Período anterior"
            onClick={goToPreviousPeriod}
            className="p-1.5 rounded text-gray-400 hover:text-white hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <div className="w-48 text-center">
            <h2 className="text-xl font-bold text-white tabular-nums">{periodLabel(period)}</h2>
            <p className="text-xs text-gray-500 tabular-nums">Total cargado: {formatCurrency(loadedTotal)}</p>
          </div>
          <button
            type="button"
            aria-label="Período siguiente"
            onClick={goToNextPeriod}
            className="p-1.5 rounded text-gray-400 hover:text-white hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
          {!isCurrentPeriod && (
            <button
              type="button"
              onClick={goToCurrentPeriod}
              className="ml-1 text-xs text-brand-400 hover:text-brand-300 underline underline-offset-2"
            >
              Volver a hoy
            </button>
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <label className="text-xs text-gray-400" htmlFor="payment-date">
              Fecha de pago
            </label>
            <input
              id="payment-date"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="border p-1.5 rounded bg-gray-700 text-gray-100 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
            />
          </div>
          {onManageItems && (
            <button
              type="button"
              onClick={onManageItems}
              aria-label="Administrar ítems"
              title="Administrar ítems"
              className="p-1.5 rounded text-gray-400 hover:text-white hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
            >
              <Cog6ToothIcon className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 -mt-3">
        <p className="text-xs text-gray-500">
          {loadedCount > 0 ? `${loadedCount} de ${totalTemplateCount} ya cargados — ` : ''}
          Tildá o escribí un monto para incluir un gasto. Enter pasa al siguiente.
        </p>
      </div>

      {saveError && <ErrorMessage message={saveError} />}

      {showSuccess && (
        <div className="bg-emerald-900/40 border border-emerald-600 text-emerald-200 px-4 py-3 rounded flex items-center gap-2 text-sm transition-opacity">
          <CheckCircleIcon className="w-5 h-5 flex-shrink-0" />
          Gastos guardados para {periodLabel(period).toLowerCase()} (pagado el{' '}
          {formatDateDisplay(paymentDate, { day: '2-digit', month: 'long', year: 'numeric' })}).
        </div>
      )}

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-9 bg-gray-800 rounded" />
          ))}
        </div>
      ) : totalTemplateCount === 0 ? (
        <div className="text-center py-16 border-t border-gray-800">
          <p className="text-gray-200 font-medium">Todavía no configuraste ningún gasto fijo.</p>
          {onManageItems && (
            <button
              type="button"
              onClick={onManageItems}
              className="mt-3 text-sm text-brand-400 hover:text-brand-300 underline underline-offset-2"
            >
              Administrar ítems
            </button>
          )}
        </div>
      ) : (
        <div>
          {groupedRows.map((group) => (
            <div key={group.id} className="border-t border-gray-700 pt-3 mt-3 first:border-t-0 first:pt-0 first:mt-0">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1 px-1">
                {group.label}
              </h3>
              <div className="divide-y divide-gray-800/80">
                {group.rows.map(({ row, index }) => (
                  row.saved ? (
                    <SavedRow
                      key={row.id}
                      row={row}
                      isEditing={editingId === row.id}
                      editValue={editDraft}
                      editSaving={editSaving}
                      editErrorHere={editingId === row.id ? editError : null}
                      onStartEdit={() => startEdit(row)}
                      onEditValueChange={setEditDraft}
                      onConfirmEdit={confirmEdit}
                      onCancelEdit={cancelEdit}
                    />
                  ) : (
                    <Row
                      key={row.id}
                      row={row}
                      index={index}
                      inputRef={(el) => (inputRefs.current[index] = el)}
                      onAmountChange={setAmount}
                      onEnter={focusInput}
                    />
                  )
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-gray-700 pt-3">
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Otros gastos puntuales</h3>
          <Button variant="outline" size="sm" onClick={() => addAdHocItem()}>
            <span className="inline-flex items-center gap-1">
              <PlusIcon className="w-4 h-4" /> Agregar
            </span>
          </Button>
        </div>

        {adHocItems.length > 0 && (
          <div className="space-y-2">
            {adHocItems.map((item) => (
              <div key={item.id} className="grid grid-cols-[1fr_7rem_9rem_2rem] items-center gap-2 px-1">
                <input
                  ref={(el) => {
                    if (el) adHocDescRefs.current[item.id] = el;
                    else delete adHocDescRefs.current[item.id];
                  }}
                  type="text"
                  placeholder="Descripción"
                  value={item.description}
                  onChange={(e) => updateAdHocItem(item.id, { description: e.target.value })}
                  className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                />
                <select
                  value={item.category}
                  onChange={(e) => updateAdHocItem(item.id, { category: e.target.value })}
                  className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                >
                  {adHocCategoryOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  value={item.amount}
                  onChange={(e) => updateAdHocItem(item.id, { amount: e.target.value })}
                  className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-right font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                />
                <button
                  type="button"
                  aria-label="Quitar"
                  onClick={() => removeAdHocItem(item.id)}
                  className="p-1.5 rounded text-red-400 hover:text-red-300 hover:bg-gray-700 justify-self-center"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-gray-900/95 backdrop-blur border-t border-gray-700 px-4 py-3 sm:px-6">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-gray-400">
              {pendingCount} {pendingCount === 1 ? 'gasto' : 'gastos'} a guardar
            </div>
            <div className="text-lg font-semibold tabular-nums text-gray-100">{formatCurrency(total)}</div>
          </div>
          <Button
            onClick={handleSave}
            disabled={pendingCount === 0 || saving}
            className="active:translate-y-px"
          >
            {saving ? 'Guardando…' : `Guardar ${pendingCount > 0 ? pendingCount : ''}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
