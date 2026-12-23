import { useState, useEffect } from 'react';
import { getEmployeeHourlyRates, getCalculatedHourlyRate, createHourlyRate, updateHourlyRate, deleteHourlyRate } from '../services/hourlyRatesApi';

export function useHourlyRates(employeeId) {
  const [hourlyRates, setHourlyRates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadHourlyRates = async () => {
    if (!employeeId) {
      setHourlyRates([]);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const rates = await getEmployeeHourlyRates(employeeId);
      setHourlyRates(rates);
    } catch (err) {
      setError(err.message);
      console.error('Error al cargar tarifas:', err);
    } finally {
      setLoading(false);
    }
  };

  const getEffectiveRate = async (month, year) => {
    if (!employeeId) return { baseRate: 0, finalRate: 0, overtimeRate: 0 };

    try {
      const rateData = await getCalculatedHourlyRate(employeeId, month, year);
      return rateData;
    } catch (err) {
      console.error('Error al obtener tarifa efectiva:', err);
      return { baseRate: 0, finalRate: 0, overtimeRate: 0 };
    }
  };

  const saveHourlyRate = async (rateData) => {
    try {
      setLoading(true);
      setError(null);
      await createHourlyRate({ ...rateData, employee_id: employeeId });
      await loadHourlyRates();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateRate = async (id, rateData) => {
    try {
      setLoading(true);
      setError(null);
      await updateHourlyRate(id, rateData);
      await loadHourlyRates();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const removeRate = async (id) => {
    try {
      setLoading(true);
      setError(null);
      await deleteHourlyRate(id);
      await loadHourlyRates();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHourlyRates();
  }, [employeeId]);

  return {
    hourlyRates,
    loading,
    error,
    loadHourlyRates,
    getEffectiveRate,
    saveHourlyRate,
    updateRate,
    removeRate
  };
}
