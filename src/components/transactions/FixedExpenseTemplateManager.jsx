import React, { useState } from 'react';
import { PlusIcon, PencilIcon, TrashIcon, ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { FIXED_EXPENSE_CATEGORIES } from '../../services/dailyTransactionsApi';
import { useFixedExpenseTemplateAdmin } from '../../hooks/useFixedExpenseTemplateAdmin';

const categoryOptions = Object.entries(FIXED_EXPENSE_CATEGORIES).map(([value, label]) => ({ value, label }));

function ReorderButtons({ onUp, onDown, disableUp, disableDown }) {
  return (
    <div className="flex flex-col -my-1">
      <button
        type="button"
        aria-label="Subir"
        onClick={onUp}
        disabled={disableUp}
        className="p-0.5 text-gray-500 hover:text-white disabled:opacity-20 disabled:hover:text-gray-500"
      >
        <ChevronUpIcon className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        aria-label="Bajar"
        onClick={onDown}
        disabled={disableDown}
        className="p-0.5 text-gray-500 hover:text-white disabled:opacity-20 disabled:hover:text-gray-500"
      >
        <ChevronDownIcon className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function ItemRow({ item, groups, isFirst, isLast, disableReorder, onMove, onEdit, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [draft, setDraft] = useState({ label: item.label, category: item.category, group_id: item.group_id });
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setDraft({ label: item.label, category: item.category, group_id: item.group_id });
    setEditing(true);
  };

  const save = async () => {
    if (!draft.label.trim()) return;
    setSaving(true);
    const result = await onEdit(item.id, draft);
    setSaving(false);
    if (!result?.error) setEditing(false);
  };

  if (editing) {
    return (
      <div className="grid grid-cols-[1fr_9rem_9rem_auto] items-center gap-2 py-1.5">
        <input
          autoFocus
          value={draft.label}
          onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
          className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        />
        <select
          value={draft.category}
          onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
          className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        >
          {categoryOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        <select
          value={draft.group_id}
          onChange={(e) => setDraft((d) => ({ ...d, group_id: e.target.value }))}
          className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        >
          {groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select>
        <div className="flex gap-1 justify-end">
          <Button size="sm" variant="outline" onClick={() => setEditing(false)}>Cancelar</Button>
          <Button size="sm" onClick={save} disabled={saving || !draft.label.trim()}>Guardar</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 py-1.5">
      <ReorderButtons
        onUp={() => onMove(item.id, 'up')}
        onDown={() => onMove(item.id, 'down')}
        disableUp={isFirst || disableReorder}
        disableDown={isLast || disableReorder}
      />
      <span className="flex-1 text-sm text-gray-200">{item.label}</span>
      <span className="text-xs text-gray-500">{FIXED_EXPENSE_CATEGORIES[item.category] || item.category}</span>
      {confirmingDelete ? (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-gray-400">¿Eliminar?</span>
          <Button size="sm" variant="outline" onClick={() => setConfirmingDelete(false)}>Cancelar</Button>
          <Button size="sm" variant="danger" onClick={() => onRemove(item.id)}>Sí</Button>
        </div>
      ) : (
        <div className="flex gap-1">
          <button
            type="button"
            aria-label="Editar ítem"
            onClick={startEdit}
            className="p-1.5 rounded text-blue-400 hover:text-blue-300 hover:bg-gray-700"
          >
            <PencilIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Eliminar ítem"
            onClick={() => setConfirmingDelete(true)}
            className="p-1.5 rounded text-red-400 hover:text-red-300 hover:bg-gray-700"
          >
            <TrashIcon className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function NewItemForm({ groupId, onAdd, onDone }) {
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState(categoryOptions[0]?.value || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    if (!label.trim()) return;
    setSaving(true);
    setError(null);
    const result = await onAdd({ label: label.trim(), category, group_id: groupId });
    setSaving(false);
    if (result?.error) setError(result.error);
    else onDone();
  };

  return (
    <div className="pl-7 py-1.5 space-y-1">
      <div className="grid grid-cols-[1fr_9rem_auto] gap-2">
        <input
          autoFocus
          placeholder="Nombre del gasto"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full border p-1.5 rounded bg-gray-700 text-gray-100 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        >
          {categoryOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={onDone}>Cancelar</Button>
          <Button size="sm" onClick={submit} disabled={saving || !label.trim()}>Agregar</Button>
        </div>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

function GroupSection({ group, items, groups, isFirst, isLast, admin }) {
  const [editingLabel, setEditingLabel] = useState(false);
  const [labelDraft, setLabelDraft] = useState(group.label);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [addingItem, setAddingItem] = useState(false);

  const saveLabel = async () => {
    if (!labelDraft.trim()) return;
    await admin.renameGroup(group.id, labelDraft.trim());
    setEditingLabel(false);
  };

  const handleDelete = async () => {
    const result = await admin.removeGroup(group.id);
    if (result?.error) {
      setDeleteError(result.error);
      setConfirmingDelete(false);
    }
  };

  return (
    <div className="border-t border-gray-700 pt-3 mt-3 first:border-t-0 first:pt-0 first:mt-0">
      <div className="flex items-center gap-3 mb-1">
        <ReorderButtons
          onUp={() => admin.moveGroup(group.id, 'up')}
          onDown={() => admin.moveGroup(group.id, 'down')}
          disableUp={isFirst || admin.mutating}
          disableDown={isLast || admin.mutating}
        />
        {editingLabel ? (
          <div className="flex items-center gap-2 flex-1">
            <input
              autoFocus
              value={labelDraft}
              onChange={(e) => setLabelDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveLabel()}
              className="border p-1 rounded bg-gray-700 text-gray-100 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
            />
            <Button size="sm" variant="outline" onClick={() => setEditingLabel(false)}>Cancelar</Button>
            <Button size="sm" onClick={saveLabel}>Guardar</Button>
          </div>
        ) : (
          <>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 flex-1">{group.label}</h3>
            {confirmingDelete ? (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-gray-400">¿Eliminar grupo?</span>
                <Button size="sm" variant="outline" onClick={() => setConfirmingDelete(false)}>Cancelar</Button>
                <Button size="sm" variant="danger" onClick={handleDelete}>Sí</Button>
              </div>
            ) : (
              <div className="flex gap-1">
                <button type="button" aria-label="Renombrar grupo" onClick={() => setEditingLabel(true)}
                  className="p-1.5 rounded text-blue-400 hover:text-blue-300 hover:bg-gray-700">
                  <PencilIcon className="w-4 h-4" />
                </button>
                <button type="button" aria-label="Eliminar grupo" onClick={() => setConfirmingDelete(true)}
                  className="p-1.5 rounded text-red-400 hover:text-red-300 hover:bg-gray-700">
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {deleteError && <p className="text-xs text-red-400 mb-1 pl-7">{deleteError}</p>}

      <div className="divide-y divide-gray-800/80 pl-7">
        {items.map((item, i) => (
          <ItemRow
            key={item.id}
            item={item}
            groups={groups}
            isFirst={i === 0}
            isLast={i === items.length - 1}
            disableReorder={admin.mutating}
            onMove={admin.moveItem}
            onEdit={admin.editItem}
            onRemove={admin.removeItem}
          />
        ))}
      </div>

      {addingItem ? (
        <NewItemForm groupId={group.id} onAdd={admin.addItem} onDone={() => setAddingItem(false)} />
      ) : (
        <div className="pl-7 pt-1">
          <Button variant="outline" size="sm" onClick={() => setAddingItem(true)}>
            <span className="inline-flex items-center gap-1"><PlusIcon className="w-3.5 h-3.5" /> Nuevo ítem</span>
          </Button>
        </div>
      )}
    </div>
  );
}

function NewGroupForm({ onAdd, onDone }) {
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!label.trim()) return;
    setSaving(true);
    await onAdd(label.trim());
    setSaving(false);
    onDone();
  };

  return (
    <div className="flex items-center gap-2">
      <input
        autoFocus
        placeholder="Nombre del grupo"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        className="border p-1.5 rounded bg-gray-700 text-gray-100 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      />
      <Button size="sm" variant="outline" onClick={onDone}>Cancelar</Button>
      <Button size="sm" onClick={submit} disabled={saving || !label.trim()}>Crear</Button>
    </div>
  );
}

export default function FixedExpenseTemplateManager() {
  const admin = useFixedExpenseTemplateAdmin();
  const [addingGroup, setAddingGroup] = useState(false);

  const sortedGroups = [...admin.groups].sort((a, b) => a.sort_order - b.sort_order);

  if (admin.loading) {
    return (
      <div className="space-y-3 animate-pulse">
        {[...Array(4)].map((_, i) => <div key={i} className="h-8 bg-gray-800 rounded" />)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        Administrá los grupos y los gastos fijos que aparecen en la Carga rápida. Borrar un ítem no afecta lo ya cargado en el historial.
      </p>

      {admin.error && <ErrorMessage message={admin.error} />}

      {sortedGroups.length === 0 && !addingGroup ? (
        <div className="text-center py-12 border-t border-gray-800">
          <p className="text-gray-300">Todavía no hay grupos.</p>
        </div>
      ) : (
        <div>
          {sortedGroups.map((group, i) => (
            <GroupSection
              key={group.id}
              group={group}
              items={admin.templates
                .filter((t) => t.group_id === group.id)
                .sort((a, b) => a.sort_order - b.sort_order)}
              groups={sortedGroups}
              isFirst={i === 0}
              isLast={i === sortedGroups.length - 1}
              admin={admin}
            />
          ))}
        </div>
      )}

      <div className="border-t border-gray-700 pt-3">
        {addingGroup ? (
          <NewGroupForm onAdd={admin.addGroup} onDone={() => setAddingGroup(false)} />
        ) : (
          <Button variant="outline" size="sm" onClick={() => setAddingGroup(true)}>
            <span className="inline-flex items-center gap-1"><PlusIcon className="w-4 h-4" /> Nuevo grupo</span>
          </Button>
        )}
      </div>
    </div>
  );
}
