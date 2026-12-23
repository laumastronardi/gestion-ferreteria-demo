import { api } from '../../api/client.js';
import { convertMonthToNumber, convertNumberToMonth } from '../../constants/index.js';
import { enrichReceiptWithCalculations, enrichReceiptsWithCalculations } from '../../utils/receiptEnrichment.js';

export async function checkReceiptExists(employeeId, month, year, excludeReceiptId = null) {
  const monthNumber = convertMonthToNumber(month);
  const res = await api.post('/receipts/check', { employeeId, month: monthNumber, year, excludeReceiptId });
  return res.exists;
}

export async function saveReceipt(receiptData) {
  const monthNumber = convertMonthToNumber(receiptData.month);
  const body = {
    employee_id: receiptData.employeeId,
    month: monthNumber,
    year: receiptData.year,
    hours_worked: receiptData.worked || 0,
    overtime_hours: receiptData.overtime || 0,
    sunday_hours: receiptData.sunday || 0,
    holiday_hours: receiptData.holiday || 0,
    base_hourly_rate: receiptData.hourlyRateData?.finalRate || 0,
    overtime_hourly_rate: receiptData.hourlyRateData?.overtimeRate || 0,
    advances: receiptData.advances || 0,
    comments: receiptData.comments || null,
    expenses: receiptData.expenses || []
  };
  const data = await api.post('/receipts', body);
  return data;
}

export async function updateReceipt(employeeId, month, year, receiptData) {
  const monthNumber = convertMonthToNumber(month);
  const body = {
    employee_id: employeeId,
    month: monthNumber,
    year,
    hours_worked: receiptData.hours_worked ?? receiptData.worked ?? 0,
    overtime_hours: receiptData.overtime_hours ?? receiptData.overtime ?? 0,
    sunday_hours: receiptData.sunday_hours ?? receiptData.sunday ?? 0,
    holiday_hours: receiptData.holiday_hours ?? receiptData.holiday ?? 0,
    base_hourly_rate: receiptData.base_hourly_rate ?? receiptData.hourlyRateData?.finalRate ?? 0,
    overtime_hourly_rate: receiptData.overtime_hourly_rate ?? receiptData.hourlyRateData?.overtimeRate ?? 0,
    advances: receiptData.advances ?? 0,
    comments: receiptData.comments ?? null,
    expenses: receiptData.expenses ?? []
  };
  const data = await api.put(`/receipts/by-employee/${employeeId}/${monthNumber}/${year}`, body);
  return convertNumberToMonth(data.month) ? { ...data, month: convertNumberToMonth(data.month) } : data;
}

export async function updateReceiptById(receiptId, receiptData) {
  const monthNumber = convertMonthToNumber(receiptData.month);
  const body = {
    employee_id: receiptData.employeeId,
    month: monthNumber,
    year: receiptData.year,
    hours_worked: receiptData.worked ?? 0,
    overtime_hours: receiptData.overtime ?? 0,
    sunday_hours: receiptData.sunday ?? 0,
    holiday_hours: receiptData.holiday ?? 0,
    base_hourly_rate: receiptData.hourlyRateData?.finalRate ?? 0,
    overtime_hourly_rate: receiptData.hourlyRateData?.overtimeRate ?? 0,
    advances: receiptData.advances ?? 0,
    comments: receiptData.comments ?? null,
    expenses: receiptData.expenses ?? []
  };
  const data = await api.put(`/receipts/${receiptId}`, body);
  return data.month ? { ...data, month: convertNumberToMonth(data.month) } : data;
}

export async function getEmployeeReceipts(employeeId, limit = 50) {
  const data = await api.get(`/receipts/employee/${employeeId}?limit=${limit}`);
  return enrichReceiptsWithCalculations(data || []);
}

export async function getReceipt(employeeId, month, year) {
  const monthNumber = convertMonthToNumber(month);
  try {
    const data = await api.get(`/receipts/one/${employeeId}/${monthNumber}/${year}`);
    const withMonth = data.month ? { ...data, month: convertNumberToMonth(data.month) } : data;
    return enrichReceiptWithCalculations(withMonth);
  } catch (e) {
    if (e.message?.includes('404') || e.message?.includes('No encontrado')) return null;
    throw e;
  }
}

export async function getAllReceipts(page = 0, pageSize = 20, filters = {}) {
  let path = `/receipts?page=${page}&pageSize=${pageSize}`;
  if (filters.employeeId) path += `&employeeId=${filters.employeeId}`;
  if (filters.year) path += `&year=${filters.year}`;
  if (filters.month) path += `&month=${convertMonthToNumber(filters.month)}`;
  const res = await api.get(path);
  const receiptsWithSpanishMonths = (res.receipts || []).map(r => ({
    ...r,
    month: convertNumberToMonth(r.month)
  }));
  return {
    receipts: enrichReceiptsWithCalculations(receiptsWithSpanishMonths),
    totalCount: res.totalCount || 0,
    totalPages: res.totalPages || 0
  };
}

export async function deleteReceipt(receiptId) {
  await api.delete(`/receipts/${receiptId}`);
}

export async function getReceiptsStatsByMonth(month, year) {
  const monthNumber = convertMonthToNumber(month);
  const data = await api.get(`/receipts/stats/${monthNumber}/${year}`);
  return data;
}

export async function getReceiptsStats() {
  const data = await api.get('/receipts/stats');
  return {
    last_month_basic_hours: data.last_month_basic_hours ?? data.month_basic_hours ?? 0,
    last_month_overtime_hours: data.last_month_overtime_hours ?? data.month_overtime_hours ?? 0,
    last_month_total_paid: data.last_month_total_paid ?? data.month_total_paid ?? 0,
    last_month_name: data.last_month_name ?? data.month_name ?? 'Sin datos',
    receipts_count: data.receipts_count ?? 0
  };
}

export async function searchReceipts(searchTerm, limit = 50) {
  const data = await api.get(`/receipts/search?q=${encodeURIComponent(searchTerm)}&limit=${limit}`);
  return enrichReceiptsWithCalculations(data || []);
}

/** Lo pagado en sueldos por mes: { 'AAAA-MM': { total, count } }. Sin descontar adelantos: también son sueldo pagado. */
export async function getLaborCostByMonth() {
  const data = await api.get('/receipts/by-year');
  const byMonth = {};
  (data || []).forEach((raw) => {
    const { total_salary: total } = enrichReceiptWithCalculations({
      ...raw,
      // MySQL manda '0.00' como texto, que JavaScript toma como un valor cargado.
      overtime_hourly_rate: parseFloat(raw.overtime_hourly_rate) || null,
      expenses: typeof raw.expenses === 'string' ? JSON.parse(raw.expenses || '[]') : raw.expenses,
    });
    const key = `${raw.year}-${String(raw.month).padStart(2, '0')}`;
    byMonth[key] ??= { total: 0, count: 0 };
    byMonth[key].total += total;
    byMonth[key].count += 1;
  });
  return byMonth;
}

export async function getReceiptsByYear() {
  const data = await api.get('/receipts/by-year');
  const enrichedData = enrichReceiptsWithCalculations(data || []);
  const groupedByYear = enrichedData.reduce((acc, receipt) => {
    const year = receipt.year;
    if (!acc[year]) {
      acc[year] = { year, totalPaid: 0, receiptsCount: 0, employees: new Set() };
    }
    acc[year].totalPaid += parseFloat(receipt.net_salary || 0);
    acc[year].receiptsCount++;
    acc[year].employees.add(receipt.employee_id);
    return acc;
  }, {});
  return Object.values(groupedByYear).map(yearData => ({
    ...yearData,
    uniqueEmployees: yearData.employees.size,
    employees: undefined
  }));
}
