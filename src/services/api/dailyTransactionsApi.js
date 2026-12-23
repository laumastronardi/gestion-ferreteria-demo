import { api } from '../../api/client.js';

export async function createTransaction(transactionData) {
  try {
    const res = await api.post('/daily-transactions', transactionData);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function getTransactionsByDate(startDate, endDate) {
  try {
    let path = '/daily-transactions?';
    if (startDate) path += `startDate=${startDate}&`;
    if (endDate) path += `endDate=${endDate}&`;
    const res = await api.get(path.slice(0, -1) || '/daily-transactions');
    return { data: res.data || res || [], error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function getTransactionsBySubcategory(subcategory) {
  try {
    const res = await api.get(`/daily-transactions?subcategory=${encodeURIComponent(subcategory)}`);
    return { data: res.data || res || [], error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function getTransactionsByDay(date) {
  try {
    const res = await api.get(`/daily-transactions/day/${date}`);
    return { data: res.data || res || [], error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function getTransactionsByMonth(month, year) {
  try {
    const res = await api.get(`/daily-transactions/month/${month}/${year}`);
    return { data: res.data || res || [], error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function updateTransaction(id, transactionData) {
  try {
    const res = await api.put(`/daily-transactions/${id}`, transactionData);
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function deleteTransaction(id) {
  try {
    const res = await api.delete(`/daily-transactions/${id}`);
    return { data: res?.data || null, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function getMonthlySummary(month, year) {
  try {
    const res = await api.get(`/daily-transactions/monthly-summary/${month}/${year}`);
    return { data: res.data, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function getAllMonthlySummaries() {
  try {
    const res = await api.get('/daily-transactions/monthly-summaries');
    return { data: res.data || res || [], error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function recalculateMonthlySummary(month, year) {
  try {
    const res = await api.post(`/daily-transactions/recalculate-monthly/${month}/${year}`);
    return { success: res.success !== false, error: null };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
