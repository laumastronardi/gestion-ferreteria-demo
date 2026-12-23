// src/services/hourlyRatesApi.js

import * as apiRates from './api/hourlyRatesApi.js';

/**
 * Obtiene todas las tarifas de un empleado
 */
export async function getEmployeeHourlyRates(employeeId) {
  return apiRates.getEmployeeHourlyRates(employeeId);
}

/**
 * Obtiene la tarifa efectiva para un empleado en un mes/año específico
 */
export async function getEffectiveHourlyRate(employeeId, month, year) {
  return apiRates.getEffectiveHourlyRate(employeeId, month, year);
}

/**
 * Crea una nueva tarifa por hora
 */
export async function createHourlyRate(hourlyRateData) {
  return apiRates.createHourlyRate(hourlyRateData);
}

/**
 * Actualiza una tarifa por hora existente
 */
export async function updateHourlyRate(id, hourlyRateData) {
  return apiRates.updateHourlyRate(id, hourlyRateData);
}

/**
 * Elimina una tarifa por hora
 */
export async function deleteHourlyRate(id) {
  return apiRates.deleteHourlyRate(id);
}

/**
 * Obtiene la tarifa por hora para un empleado en una fecha específica
 */
export async function getCalculatedHourlyRate(employeeId, month, year) {
  return apiRates.getCalculatedHourlyRate(employeeId, month, year);
}
