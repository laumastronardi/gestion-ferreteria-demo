import { api } from '../../api/client.js';
import { convertMonthToNumber } from '../../constants';

/** Convierte mes (nombre o número) a número 1-12 para la API */
function toMonthNumber(month) {
  if (typeof month === 'number' && month >= 1 && month <= 12) return month;
  return convertMonthToNumber(String(month)) || 1;
}

export async function getEmployeeHourlyRates(employeeId) {
  return api.get(`/hourly-rates/employee/${employeeId}`);
}

export async function getEffectiveHourlyRate(employeeId, month, year) {
  const monthNum = toMonthNumber(month);
  const data = await api.get(`/hourly-rates/effective/${employeeId}/${monthNum}/${year}`);
  return Array.isArray(data) ? data[0] : data;
}

export async function getCalculatedHourlyRate(employeeId, month, year) {
  const monthNum = toMonthNumber(month);
  const data = await api.get(`/hourly-rates/effective/${employeeId}/${monthNum}/${year}`);
  const rate = Array.isArray(data) ? data[0] : data;
  const baseRate = parseFloat(rate?.base_rate ?? rate?.base_hourly_rate ?? 0) || 0;
  const overtimeRate = parseFloat(rate?.overtime_rate ?? rate?.overtime_hourly_rate ?? 0) || 0;
  return { baseRate, finalRate: baseRate, overtimeRate };
}

export async function createHourlyRate(data) {
  return api.post('/hourly-rates', data);
}

export async function updateHourlyRate(id, data) {
  return api.put(`/hourly-rates/${id}`, data);
}

export async function deleteHourlyRate(id) {
  return api.delete(`/hourly-rates/${id}`);
}
