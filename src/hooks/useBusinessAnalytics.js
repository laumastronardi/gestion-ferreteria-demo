// Datos de la vista de Análisis: los carga una sola vez y calcula el período elegido con las funciones de
// components/stats (profit.js y metrics.js). Cambiar de período no vuelve a pedir nada al servidor.
import { useEffect, useMemo, useState } from 'react';
import { getDailySales } from '../services/dailySalesApi';
import { getSupplierInvoices } from '../services/supplierInvoicesApi';
import { getLaborCostByMonth } from '../services/receiptsApi';
import { getTransactionsByDate, DOUBLE_COUNTED_EXPENSE_CATEGORIES } from '../services/dailyTransactionsApi';
import { getFixedExpenseTemplates } from '../services/fixedExpenseTemplatesApi';
import { getCurrentDateString } from '../utils/dateTime';
import { isInRange } from '../components/stats/periods';
import { analyzePeriod, computeMonthlyHistory, prepareData } from '../components/stats/profit';
import { computeExpenseRanking, computePending, computeSeasonalProjection } from '../components/stats/metrics';

// Los servicios devuelven { data, error } en vez de tirar el error: acá se tira, para no tomar una falla como $0.
async function load(request) {
  const { data, error } = await request;
  if (error) throw new Error(error);
  return data;
}

const isFixedExpense = (t) => t.type === 'expense' && !DOUBLE_COUNTED_EXPENSE_CATEGORIES.includes(t.category);

async function loadEverything() {
  const [sales, invoices, labor, transactions, templates] = await Promise.allSettled([
    load(getDailySales()),
    load(getSupplierInvoices()),
    getLaborCostByMonth(),
    load(getTransactionsByDate()),
    load(getFixedExpenseTemplates()),
  ]);

  // Sin ventas o facturas no hay nada para mostrar. Lo demás se avisa y se muestra el resto.
  if (sales.status === 'rejected') throw sales.reason;
  if (invoices.status === 'rejected') throw invoices.reason;

  const failed = [];
  if (labor.status === 'rejected') failed.push('los sueldos');
  if (transactions.status === 'rejected') failed.push('los gastos fijos');
  if (templates.status === 'rejected') failed.push('la lista de gastos fijos');

  return {
    failed,
    data: prepareData({
      sales: sales.value,
      invoices: invoices.value,
      laborByMonth: labor.value || {},
      fixedExpenses: (transactions.value || []).filter(isFixedExpense),
      templates: templates.value?.templates || [],
    }),
  };
}

export function useBusinessAnalytics(dateRange) {
  const [loaded, setLoaded] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    loadEverything()
      .then((result) => { if (!cancelled) setLoaded(result); })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, []);

  const today = getCurrentDateString();

  // Lo que no depende del período elegido.
  const general = useMemo(() => {
    if (!loaded) return null;
    const { sales, invoices } = loaded.data;
    return {
      history: computeMonthlyHistory(loaded.data, today),
      projection: computeSeasonalProjection(sales, today),
      pending: computePending(invoices.filter((inv) => inv.payment_status !== 'Pagado')),
    };
  }, [loaded, today]);

  const period = useMemo(() => {
    if (!loaded) return null;
    const profit = analyzePeriod(loaded.data, dateRange, today);
    const invoices = loaded.data.invoices.filter((inv) => isInRange(inv.invoice_date, profit.range));
    return { profit, expenseRanking: computeExpenseRanking(invoices, profit) };
  }, [loaded, dateRange, today]);

  return {
    error,
    data: loaded ? { ...general, ...period, failed: loaded.failed, today } : null,
  };
}
