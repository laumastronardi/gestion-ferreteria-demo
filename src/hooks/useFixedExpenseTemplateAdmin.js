import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getFixedExpenseTemplates,
  createFixedExpenseGroup,
  updateFixedExpenseGroup,
  deleteFixedExpenseGroup,
  createFixedExpenseTemplate,
  updateFixedExpenseTemplate,
  deleteFixedExpenseTemplate,
} from '../services/fixedExpenseTemplatesApi';

export function useFixedExpenseTemplateAdmin() {
  const [groups, setGroups] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mutating, setMutating] = useState(false);
  // Solo mostramos el skeleton en la carga inicial. Los refresh posteriores
  // (después de crear/editar/borrar) actualizan la lista en el lugar, sin
  // reemplazar todo el panel por el skeleton y perder el scroll.
  const hasLoadedRef = useRef(false);
  // Evita que dos mutaciones (p. ej. dos clicks de reordenar antes de que el
  // primero refresque) corran en simultáneo: sin esto, la segunda arranca con
  // un `templates`/`groups` desactualizado y calcula mal el swap de
  // sort_order, dejando valores duplicados/inconsistentes en la base.
  const mutatingRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!hasLoadedRef.current) setLoading(true);
    const result = await getFixedExpenseTemplates();
    setError(result.error || null);
    setGroups(result.data?.groups || []);
    setTemplates(result.data?.templates || []);
    setLoading(false);
    hasLoadedRef.current = true;
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const runExclusive = useCallback(async (fn) => {
    if (mutatingRef.current) return { error: 'Esperá a que termine la acción anterior.' };
    mutatingRef.current = true;
    setMutating(true);
    try {
      return await fn();
    } finally {
      mutatingRef.current = false;
      setMutating(false);
    }
  }, []);

  const addGroup = useCallback((label) => runExclusive(async () => {
    const result = await createFixedExpenseGroup(label);
    if (!result.error) await refresh();
    return result;
  }), [runExclusive, refresh]);

  const renameGroup = useCallback((id, label) => runExclusive(async () => {
    const result = await updateFixedExpenseGroup(id, { label });
    if (!result.error) await refresh();
    return result;
  }), [runExclusive, refresh]);

  const removeGroup = useCallback((id) => runExclusive(async () => {
    const result = await deleteFixedExpenseGroup(id);
    if (!result.error) await refresh();
    return result;
  }), [runExclusive, refresh]);

  const moveGroup = useCallback((id, direction) => runExclusive(async () => {
    const sorted = [...groups].sort((a, b) => a.sort_order - b.sort_order);
    const idx = sorted.findIndex((g) => g.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= sorted.length) return { error: null };
    const a = sorted[idx];
    const b = sorted[swapIdx];
    await Promise.all([
      updateFixedExpenseGroup(a.id, { sort_order: b.sort_order }),
      updateFixedExpenseGroup(b.id, { sort_order: a.sort_order }),
    ]);
    await refresh();
    return { error: null };
  }), [runExclusive, groups, refresh]);

  const addItem = useCallback((data) => runExclusive(async () => {
    const result = await createFixedExpenseTemplate(data);
    if (!result.error) await refresh();
    return result;
  }), [runExclusive, refresh]);

  const editItem = useCallback((id, patch) => runExclusive(async () => {
    const result = await updateFixedExpenseTemplate(id, patch);
    if (!result.error) await refresh();
    return result;
  }), [runExclusive, refresh]);

  const removeItem = useCallback((id) => runExclusive(async () => {
    const result = await deleteFixedExpenseTemplate(id);
    if (!result.error) await refresh();
    return result;
  }), [runExclusive, refresh]);

  const moveItem = useCallback((id, direction) => runExclusive(async () => {
    const item = templates.find((t) => t.id === id);
    if (!item) return { error: null };
    const siblings = templates
      .filter((t) => t.group_id === item.group_id)
      .sort((a, b) => a.sort_order - b.sort_order);
    const idx = siblings.findIndex((t) => t.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= siblings.length) return { error: null };
    const other = siblings[swapIdx];
    await Promise.all([
      updateFixedExpenseTemplate(item.id, { sort_order: other.sort_order }),
      updateFixedExpenseTemplate(other.id, { sort_order: item.sort_order }),
    ]);
    await refresh();
    return { error: null };
  }), [runExclusive, templates, refresh]);

  return {
    groups,
    templates,
    loading,
    error,
    mutating,
    refresh,
    addGroup,
    renameGroup,
    removeGroup,
    moveGroup,
    addItem,
    editItem,
    removeItem,
    moveItem,
  };
}
