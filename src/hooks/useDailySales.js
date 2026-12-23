// src/hooks/useDailySales.js
import { useState, useCallback } from 'react';
import {
  getDailySales,
  createDailySale,
  createBulkDailySales,
  updateDailySale,
  deleteDailySale,
  importDailySalesFromExcel,
  getDailySalesSummary,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  CARD_TYPES,
  CARD_TYPE_LABELS
} from '../services/dailySalesApi';

export const useDailySales = () => {
  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // =============================================
  // GESTIÓN DE VENTAS DIARIAS
  // =============================================

  const loadSales = useCallback(async (filters = {}) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getDailySales(filters);
      if (result.error) {
        throw new Error(result.error);
      }
      setSales(result.data);
    } catch (err) {
      console.error('Error loading sales:', err);
      setError(err.message);
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const addSale = async (saleData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await createDailySale(saleData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setSales(prev => [result.data, ...prev]);
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const addBulkSales = async (salesData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await createBulkDailySales(salesData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      // Agregar las nuevas ventas al estado
      setSales(prev => [...result.data, ...prev]);
      return { 
        success: true, 
        data: result.data,
        count: result.count 
      };
    } catch (err) {
      setError(err.message);
      return { 
        success: false, 
        error: err.message,
        count: 0
      };
    } finally {
      setLoading(false);
    }
  };

  const editSale = async (id, saleData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await updateDailySale(id, saleData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setSales(prev => prev.map(sale => 
        sale.id === id ? result.data : sale
      ));
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const removeSale = async (id) => {
    setLoading(true);
    setError(null);

    try {
      const result = await deleteDailySale(id);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setSales(prev => prev.filter(sale => sale.id !== id));
      return { success: true };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // =============================================
  // IMPORTACIÓN DE EXCEL
  // =============================================

  const importFromExcel = async (salesData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await importDailySalesFromExcel(salesData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      // Recargar datos después de la importación
      await loadSales();
      
      // Retornar resultado con resumen detallado
      return { 
        success: true, 
        data: result.data,
        summary: result.summary || {
          total: salesData.length,
          imported: result.data?.length || 0,
          skipped: 0,
          errors: 0
        }
      };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // =============================================
  // RESÚMENES Y ESTADÍSTICAS
  // =============================================

  const loadSummary = useCallback(async (filters = {}) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getDailySalesSummary(filters);
      if (result.error) {
        throw new Error(result.error);
      }
      setSummary(result.data);
    } catch (err) {
      console.error('Error loading summary:', err);
      setError(err.message);
      setSummary([]);
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    // Estado
    sales,
    summary,
    loading,
    error,
    
    // Métodos
    loadSales,
    addSale,
    addBulkSales,
    editSale,
    removeSale,
    importFromExcel,
    loadSummary,
    
    // Constantes
    PAYMENT_METHODS,
    PAYMENT_METHOD_LABELS,
    CARD_TYPES,
    CARD_TYPE_LABELS
  };
};
