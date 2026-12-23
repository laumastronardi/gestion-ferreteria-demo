import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createTransaction, updateTransaction, getTransactionsByDate, getTransactionsBySubcategory } from '../services/dailyTransactionsApi';
import { getFixedExpenseTemplates } from '../services/fixedExpenseTemplatesApi';
import { getCurrentDateString, getCurrentDateArgentina, addDays } from '../utils/dateTime';

const HINTS_LOOKBACK_DAYS = 180;

const isValidAmount = (value) => {
  const n = parseFloat(value);
  return value !== '' && value !== null && value !== undefined && !isNaN(n) && n > 0;
};

const periodKeyOf = ({ year, month }) => `${year}-${String(month).padStart(2, '0')}`;

const currentPeriod = () => {
  const d = getCurrentDateArgentina();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

let adHocSeq = 0;
const nextAdHocId = () => `adhoc-${++adHocSeq}`;

export function useFixedExpenseQuickEntry() {
  const [period, setPeriod] = useState(currentPeriod);
  const [paymentDate, setPaymentDate] = useState(() => getCurrentDateString());
  const [groups, setGroups] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [amounts, setAmounts] = useState({});
  const [lastAmounts, setLastAmounts] = useState({});
  const [loadingHints, setLoadingHints] = useState(true);
  const [loadedByLabel, setLoadedByLabel] = useState({});
  const [loadedTotal, setLoadedTotal] = useState(0);
  const [loadingPeriod, setLoadingPeriod] = useState(true);
  const [adHocItems, setAdHocItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(null);

  const periodKey = periodKeyOf(period);

  // Cada refresh posterior (tras guardar, editar, o cambiar de período) solo
  // actualiza los datos en el lugar — el skeleton de carga es únicamente para
  // el primer montaje, para no perder el scroll ni parpadear toda la lista
  // cada vez que se confirma un gasto.
  const hasLoadedTemplatesRef = useRef(false);
  const hasLoadedHintsRef = useRef(false);
  const hasLoadedPeriodRef = useRef(false);

  const refreshTemplates = useCallback(async () => {
    if (!hasLoadedTemplatesRef.current) setLoadingTemplates(true);
    try {
      const result = await getFixedExpenseTemplates();
      setGroups(result.data?.groups || []);
      setTemplates(result.data?.templates || []);
    } finally {
      setLoadingTemplates(false);
      hasLoadedTemplatesRef.current = true;
    }
  }, []);

  const refreshHints = useCallback(async () => {
    if (!hasLoadedHintsRef.current) setLoadingHints(true);
    try {
      const since = addDays(getCurrentDateString(), -HINTS_LOOKBACK_DAYS);
      const result = await getTransactionsByDate(since, null);
      const rows = result.data || [];
      // Ya vienen ordenadas por fecha/created_at desc, así que la primera
      // aparición de cada descripción es la más reciente. Se matchea por
      // descripción exacta (no por category): varios ítems comparten category
      // a propósito (Luz/Redes/Internet/TV son todos "utilities"), así que
      // agrupar por category mezclaba el monto de uno con el hint de otro.
      const latest = {};
      for (const row of rows) {
        if (row.type !== 'expense' || !row.description) continue;
        const key = row.description.trim();
        if (!latest[key]) {
          latest[key] = { amount: parseFloat(row.amount) || 0, date: row.date };
        }
      }
      setLastAmounts(latest);
    } finally {
      setLoadingHints(false);
      hasLoadedHintsRef.current = true;
    }
  }, []);

  const refreshLoadedForPeriod = useCallback(async (key) => {
    if (!hasLoadedPeriodRef.current) setLoadingPeriod(true);
    try {
      const result = await getTransactionsBySubcategory(key);
      const rows = result.data || [];
      // Guardamos la fila completa (no solo el nombre) para poder mostrar el
      // monto ya cargado y editarlo in situ, en vez de ocultarlo.
      const byLabel = {};
      let total = 0;
      for (const r of rows) {
        if (r.type !== 'expense' || !r.description) continue;
        total += parseFloat(r.amount) || 0;
        const key2 = r.description.trim();
        if (!byLabel[key2]) byLabel[key2] = r;
      }
      setLoadedByLabel(byLabel);
      // Suma de todo lo cargado para el período (incluye los gastos puntuales
      // ad-hoc, que no están en templates y por eso no aparecen en `rows`).
      setLoadedTotal(total);
    } finally {
      setLoadingPeriod(false);
      hasLoadedPeriodRef.current = true;
    }
  }, []);

  useEffect(() => {
    refreshTemplates();
  }, [refreshTemplates]);

  useEffect(() => {
    refreshHints();
  }, [refreshHints]);

  useEffect(() => {
    refreshLoadedForPeriod(periodKey);
  }, [periodKey, refreshLoadedForPeriod]);

  const goToPreviousPeriod = useCallback(() => {
    setPeriod((prev) => {
      const month = prev.month === 1 ? 12 : prev.month - 1;
      const year = prev.month === 1 ? prev.year - 1 : prev.year;
      return { year, month };
    });
  }, []);

  const goToNextPeriod = useCallback(() => {
    setPeriod((prev) => {
      const month = prev.month === 12 ? 1 : prev.month + 1;
      const year = prev.month === 12 ? prev.year + 1 : prev.year;
      return { year, month };
    });
  }, []);

  const goToCurrentPeriod = useCallback(() => setPeriod(currentPeriod()), []);

  const setAmount = useCallback((id, value) => {
    setAmounts((prev) => ({ ...prev, [id]: value }));
  }, []);

  const addAdHocItem = useCallback(() => {
    const id = nextAdHocId();
    setAdHocItems((prev) => [...prev, { id, description: '', amount: '', category: 'other_expenses' }]);
    return id;
  }, []);

  const updateAdHocItem = useCallback((id, patch) => {
    setAdHocItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const removeAdHocItem = useCallback((id) => {
    setAdHocItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // El gasto ya cargado para este período (independiente de la fecha de pago,
  // se matchea por descripción exacta contra subcategory = periodKey) se
  // muestra con su monto y un lápiz para editarlo, en vez de ocultarse.
  const rows = useMemo(() => {
    return templates.map((template) => ({
      ...template,
      group: template.group_id,
      amount: amounts[template.id] ?? '',
      hint: lastAmounts[template.label] || null,
      saved: loadedByLabel[template.label] || null,
    }));
  }, [templates, amounts, lastAmounts, loadedByLabel]);

  const loadedCount = rows.filter((row) => row.saved).length;

  const validAdHocItems = useMemo(
    () => adHocItems.filter((item) => item.description.trim() && isValidAmount(item.amount)),
    [adHocItems]
  );

  const pendingEntries = useMemo(() => {
    const templateEntries = rows
      .filter((row) => !row.saved && isValidAmount(row.amount))
      .map((row) => ({
        type: 'expense',
        date: paymentDate,
        category: row.category,
        subcategory: periodKey,
        description: row.label,
        amount: parseFloat(row.amount),
      }));
    const adHocEntries = validAdHocItems.map((item) => ({
      type: 'expense',
      date: paymentDate,
      category: item.category,
      subcategory: periodKey,
      description: item.description.trim(),
      amount: parseFloat(item.amount),
    }));
    return [...templateEntries, ...adHocEntries];
  }, [rows, validAdHocItems, paymentDate, periodKey]);

  const total = useMemo(
    () => pendingEntries.reduce((sum, entry) => sum + entry.amount, 0),
    [pendingEntries]
  );

  const saveAll = useCallback(async () => {
    if (pendingEntries.length === 0) return { success: false, savedCount: 0 };

    setSaving(true);
    setSaveError(null);

    const results = await Promise.all(pendingEntries.map((entry) => createTransaction(entry)));
    const failed = results.filter((r) => r.error);

    setSaving(false);

    if (failed.length > 0) {
      setSaveError(`${failed.length} de ${pendingEntries.length} gastos no se pudieron guardar.`);
      return { success: false, savedCount: pendingEntries.length - failed.length };
    }

    setAmounts({});
    setAdHocItems([]);
    setLastSavedAt(new Date());
    await Promise.all([refreshHints(), refreshLoadedForPeriod(periodKey)]);

    return { success: true, savedCount: pendingEntries.length };
  }, [pendingEntries, refreshHints, refreshLoadedForPeriod, periodKey]);

  // Edita el monto de un gasto ya cargado para este período. A diferencia de
  // saveAll (que crea filas nuevas), esto actualiza la transacción existente.
  const updateSavedAmount = useCallback(async (templateId, newAmount) => {
    const template = templates.find((t) => t.id === templateId);
    const saved = template && loadedByLabel[template.label];
    if (!saved || !isValidAmount(newAmount)) return { success: false };

    setEditSaving(true);
    setEditError(null);

    const result = await updateTransaction(saved.id, {
      date: saved.date,
      type: saved.type,
      category: saved.category,
      subcategory: saved.subcategory,
      description: saved.description,
      amount: parseFloat(newAmount),
      reference_number: saved.reference_number,
      card_type: saved.card_type,
      card_method: saved.card_method,
    });

    setEditSaving(false);

    if (result.error) {
      setEditError(result.error);
      return { success: false, error: result.error };
    }

    await Promise.all([refreshHints(), refreshLoadedForPeriod(periodKey)]);
    return { success: true };
  }, [templates, loadedByLabel, periodKey, refreshHints, refreshLoadedForPeriod]);

  return {
    period,
    periodKey,
    goToPreviousPeriod,
    goToNextPeriod,
    goToCurrentPeriod,
    isCurrentPeriod: periodKey === periodKeyOf(currentPeriod()),
    paymentDate,
    setPaymentDate,
    groups,
    rows,
    loadedCount,
    loadedTotal,
    totalTemplateCount: rows.length,
    setAmount,
    updateSavedAmount,
    editSaving,
    editError,
    adHocItems,
    addAdHocItem,
    updateAdHocItem,
    removeAdHocItem,
    loading: loadingHints || loadingPeriod || loadingTemplates,
    saving,
    saveError,
    lastSavedAt,
    pendingCount: pendingEntries.length,
    total,
    saveAll,
  };
}
