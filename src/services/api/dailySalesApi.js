import { api } from '../../api/client.js';
import { normalizeDateToISO } from '../../utils/dateTime.js';

export async function getDailySales(filters = {}) {
  try {
    const params = new URLSearchParams();
    if (filters.startDate) {
      const d = normalizeDateToISO(filters.startDate);
      if (d) params.set('startDate', d);
    }
    if (filters.endDate) {
      const d = normalizeDateToISO(filters.endDate);
      if (d) params.set('endDate', d);
    }
    if (filters.paymentMethod) params.set('paymentMethod', filters.paymentMethod);
    const qs = params.toString();
    const path = qs ? `/daily-sales?${qs}` : '/daily-sales';
    const res = await api.get(path);
    return { data: res.data || res || [], error: null };
  } catch (e) {
    return { data: [], error: e.message };
  }
}

export async function createDailySale(saleData) {
  try {
    const res = await api.post('/daily-sales', {
      date: saleData.date,
      amount: parseFloat(saleData.amount),
      payment_method: saleData.payment_method,
      card_type: saleData.card_type || null
    });
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function createBulkDailySales(salesData) {
  try {
    const sales = salesData.map(s => ({
      date: s.date,
      amount: parseFloat(s.amount),
      payment_method: s.payment_method,
      card_type: s.card_type || null
    }));
    const res = await api.post('/daily-sales/bulk', sales);
    return {
      data: res.data || [],
      error: null,
      success: res.success !== false,
      count: res.count || (res.data?.length ?? 0)
    };
  } catch (e) {
    return { data: null, error: e.message, success: false, count: 0 };
  }
}

export async function updateDailySale(id, saleData) {
  try {
    const res = await api.put(`/daily-sales/${id}`, {
      date: saleData.date,
      amount: parseFloat(saleData.amount),
      payment_method: saleData.payment_method,
      card_type: saleData.card_type || null
    });
    return { data: res.data || res, error: null };
  } catch (e) {
    return { data: null, error: e.message };
  }
}

export async function deleteDailySale(id) {
  try {
    await api.delete(`/daily-sales/${id}`);
    return { error: null };
  } catch (e) {
    return { error: e.message };
  }
}

export async function checkForDuplicateSale(date, amount, paymentMethod) {
  try {
    const res = await api.get(
      `/daily-sales/check-duplicate?date=${date}&amount=${parseFloat(amount)}&payment_method=${paymentMethod}`
    );
    return { exists: res.exists || false, existingSale: res.existingSale || null };
  } catch (e) {
    return { exists: false, existingSale: null };
  }
}
