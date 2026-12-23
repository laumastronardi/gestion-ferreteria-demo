// src/hooks/useReceipts.js
import { useState, useEffect } from 'react';
import {
  saveReceipt,
  updateReceipt,
  updateReceiptById,
  checkReceiptExists,
  getEmployeeReceipts,
  getReceipt,
  getAllReceipts,
  deleteReceipt,
  getReceiptsStats,
  getReceiptsStatsByMonth,
  searchReceipts,
  getReceiptsByYear
} from '../services/receiptsApi';

export function useReceipts() {
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);

  const handleError = (err) => {
    console.error('Error en useReceipts:', err);
    setError(err.message);
  };

  const clearError = () => {
    setError(null);
  };

  // Guardar un nuevo recibo
  const saveReceiptData = async (receiptData) => {
    try {
      setLoading(true);
      setError(null);
      const savedReceipt = await saveReceipt(receiptData);
      return savedReceipt;
    } catch (err) {
      handleError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Actualizar un recibo existente
  const updateReceiptData = async (receiptId, receiptData) => {
    try {
      setLoading(true);
      setError(null);
      const updatedReceipt = await updateReceiptById(receiptId, receiptData);
      return updatedReceipt;
    } catch (err) {
      handleError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Verificar si existe un recibo
  const checkReceiptExistsData = async (employeeId, month, year, excludeReceiptId = null) => {
    try {
      return await checkReceiptExists(employeeId, month, year, excludeReceiptId);
    } catch (err) {
      handleError(err);
      return false;
    }
  };

  // Obtener recibos de un empleado específico
  const loadEmployeeReceipts = async (employeeId, limit = 50) => {
    try {
      setLoading(true);
      setError(null);
      const employeeReceipts = await getEmployeeReceipts(employeeId, limit);
      setReceipts(employeeReceipts);
      return employeeReceipts;
    } catch (err) {
      handleError(err);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Obtener todos los recibos con paginación
  const loadAllReceipts = async (page = 0, pageSize = 20, filters = {}) => {
    try {
      setLoading(true);
      setError(null);
      const result = await getAllReceipts(page, pageSize, filters);
      setReceipts(result.receipts);
      return result;
    } catch (err) {
      handleError(err);
      return { receipts: [], totalCount: 0, totalPages: 0 };
    } finally {
      setLoading(false);
    }
  };

  // Obtener un recibo específico
  const loadReceipt = async (employeeId, month, year) => {
    try {
      setLoading(true);
      setError(null);
      const receipt = await getReceipt(employeeId, month, year);
      return receipt;
    } catch (err) {
      handleError(err);
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Eliminar un recibo
  const removeReceipt = async (receiptId) => {
    try {
      setLoading(true);
      setError(null);
      await deleteReceipt(receiptId);
      // Actualizar la lista local
      setReceipts(prev => prev.filter(receipt => receipt.id !== receiptId));
    } catch (err) {
      handleError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Cargar estadísticas
  const loadStats = async () => {
    try {
      setError(null);
      const receiptStats = await getReceiptsStats();
      setStats(receiptStats);
      return receiptStats;
    } catch (err) {
      handleError(err);
      return null;
    }
  };

  // Cargar estadísticas por mes específico
  const loadStatsByMonth = async (month, year) => {
    try {
      setError(null);
      const receiptStats = await getReceiptsStatsByMonth(month, year);
      setStats(receiptStats);
      return receiptStats;
    } catch (err) {
      handleError(err);
      return null;
    }
  };

  // Buscar recibos
  const searchReceiptsData = async (searchTerm, limit = 50) => {
    try {
      setLoading(true);
      setError(null);
      const results = await searchReceipts(searchTerm, limit);
      setReceipts(results);
      return results;
    } catch (err) {
      handleError(err);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Obtener estadísticas por año
  const loadYearlyStats = async () => {
    try {
      setError(null);
      const yearlyData = await getReceiptsByYear();
      return yearlyData;
    } catch (err) {
      handleError(err);
      return [];
    }
  };

  return {
    receipts,
    loading,
    error,
    stats,
    saveReceiptData,
    updateReceiptData,
    checkReceiptExistsData,
    loadEmployeeReceipts,
    loadAllReceipts,
    loadReceipt,
    removeReceipt,
    loadStats,
    loadStatsByMonth,
    searchReceiptsData,
    loadYearlyStats,
    clearError
  };
}

export function useReceiptHistory(employeeId) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (employeeId) {
      loadHistory();
    }
  }, [employeeId]);

  const loadHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const employeeReceipts = await getEmployeeReceipts(employeeId);
      setHistory(employeeReceipts);
    } catch (err) {
      console.error('Error cargando historial:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return {
    history,
    loading,
    error,
    refreshHistory: loadHistory
  };
}
