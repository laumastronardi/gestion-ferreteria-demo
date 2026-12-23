  import { useState, useCallback } from 'react';
import {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierInvoices,
  createSupplierInvoice,
  updateSupplierInvoice,
  deleteSupplierInvoice,
  importSupplierInvoicesFromExcel,
  getMonthlySupplierPurchases,
  getAllMonthlySupplierPurchases,
  INVOICE_TYPES,
  INVOICE_TYPE_LABELS,
  PAYMENT_STATUS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_COLORS
} from '../services/supplierInvoicesApi';

export const useSupplierInvoices = () => {
  const [suppliers, setSuppliers] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [monthlySummary, setMonthlySummary] = useState(null);
  const [monthlySummaries, setMonthlySummaries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [importResults, setImportResults] = useState(null);
  const [importProgress, setImportProgress] = useState({
    isProcessing: false,
    current: 0,
    total: 0,
    stage: '',
    cancelled: false
  });

  // =============================================
  // GESTIÓN DE PROVEEDORES
  // =============================================

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getSuppliers();
      if (result.error) {
        throw new Error(result.error);
      }
      setSuppliers(result.data);
    } catch (err) {
      console.error('Error loading suppliers:', err);
      setError(err.message);
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const addSupplier = async (supplierData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await createSupplier(supplierData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setSuppliers(prev => [result.data, ...prev].sort((a, b) => a.name.localeCompare(b.name)));
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const editSupplier = async (supplierId, supplierData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await updateSupplier(supplierId, supplierData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setSuppliers(prev => 
        prev.map(supplier => 
          supplier.id === supplierId ? result.data : supplier
        ).sort((a, b) => a.name.localeCompare(b.name))
      );
      
      // Actualizar las facturas en memoria con los nuevos datos del proveedor
      // en lugar de recargar toda la lista
      setInvoices(prev => 
        prev.map(invoice => 
          invoice.supplier_id === supplierId 
            ? { ...invoice, suppliers: result.data }
            : invoice
        )
      );
      
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const removeSupplier = async (supplierId) => {
    setError(null);
    try {
      const result = await deleteSupplier(supplierId);
      if (result.error) {
        throw new Error(result.error);
      }
      setSuppliers(prev => prev.filter(s => s.id !== supplierId));
      setInvoices(prev => prev.filter(inv => inv.supplier_id !== supplierId));
      return { success: true };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    }
  };

  // =============================================
  // GESTIÓN DE FACTURAS
  // =============================================

  const loadInvoices = useCallback(async (filters = {}) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getSupplierInvoices(filters);
      if (result.error) {
        throw new Error(result.error);
      }
      setInvoices(result.data);
    } catch (err) {
      console.error('Error loading invoices:', err);
      setError(err.message);
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const addInvoice = async (invoiceData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await createSupplierInvoice(invoiceData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setInvoices(prev => [result.data, ...prev]);
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  const editInvoice = async (id, invoiceData) => {
    setLoading(true);
    setError(null);

    try {
      const result = await updateSupplierInvoice(id, invoiceData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setInvoices(prev => 
        prev.map(invoice => 
          invoice.id === id ? result.data : invoice
        )
      );
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Función específica para actualizar estado de pago sin loading global
  const updatePaymentStatus = async (id, updateData) => {
    setError(null);

    try {
      const result = await updateSupplierInvoice(id, updateData);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setInvoices(prev => 
        prev.map(invoice => 
          invoice.id === id ? result.data : invoice
        )
      );
      return { success: true, data: result.data };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    }
  };

  const removeInvoice = async (id) => {
    setLoading(true);
    setError(null);

    try {
      const result = await deleteSupplierInvoice(id);
      if (result.error) {
        throw new Error(result.error);
      }
      
      setInvoices(prev => prev.filter(invoice => invoice.id !== id));
      return { success: true };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // =============================================
  // IMPORTACIÓN DESDE EXCEL
  // =============================================

  const importFromExcel = async (excelData) => {
    setLoading(true);
    setError(null);
    setImportResults(null);
    setImportProgress({
      isProcessing: true,
      current: 0,
      total: excelData.length,
      stage: 'Iniciando procesamiento...',
      cancelled: false
    });

    try {
      const results = await importSupplierInvoicesFromExcel(excelData, (progress) => {
        setImportProgress(prev => {
          if (prev.cancelled) {
            throw new Error('Importación cancelada por el usuario');
          }
          return {
            ...prev,
            current: progress.current,
            stage: progress.stage || prev.stage,
            errors: progress.errors || 0,
            success: progress.success || 0,
            counters: progress.counters || {}
          };
        });
      });
      
      setImportResults(results);
      
      // Recargar datos si hubo éxitos
      if (results.success.length > 0) {
        setImportProgress(prev => ({
          ...prev,
          stage: 'Recargando datos...'
        }));
        await loadInvoices();
        await loadSuppliers();
      }
      
      return { success: true, data: results };
    } catch (err) {
      if (err.message === 'Importación cancelada por el usuario') {
        setImportResults({ 
          success: [], 
          errors: [{ row: 0, data: {}, errors: ['Importación cancelada por el usuario'] }],
          created_suppliers: [],
          import_batch_id: null
        });
        return { success: false, error: 'Importación cancelada' };
      }
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
      setImportProgress({
        isProcessing: false,
        current: 0,
        total: 0,
        stage: '',
        cancelled: false
      });
    }
  };

  const cancelImport = () => {
    setImportProgress(prev => ({
      ...prev,
      cancelled: true,
      stage: 'Cancelando...'
    }));
  };

  const clearImportResults = () => {
    setImportResults(null);
  };

  // =============================================
  // REPORTES Y ESTADÍSTICAS
  // =============================================

  const loadMonthlySummary = async (month, year) => {
    setError(null);
    
    try {
      const result = await getMonthlySupplierPurchases(year, month);
      setMonthlySummary(result.data);
    } catch (err) {
      console.error('Error loading monthly summary:', err);
      setMonthlySummary(null);
    }
  };

  const loadAllMonthlySummaries = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await getAllMonthlySupplierPurchases();
      if (result.error) {
        throw new Error(result.error);
      }
      setMonthlySummaries(result.data);
    } catch (err) {
      setError(err.message);
      setMonthlySummaries([]);
    } finally {
      setLoading(false);
    }
  };

  // =============================================
  // UTILIDADES
  // =============================================

  const filterInvoices = (criteria) => {
    return invoices.filter(invoice => {
      return Object.keys(criteria).every(key => {
        if (!criteria[key]) return true;
        
        if (key === 'supplier_name') {
          return invoice.suppliers.name.toLowerCase().includes(criteria[key].toLowerCase());
        }
        
        if (key === 'invoice_number') {
          return invoice.invoice_number.includes(criteria[key]);
        }
        
        return invoice[key] === criteria[key];
      });
    });
  };

  const clearError = () => {
    setError(null);
  };

  return {
    // Estado
    suppliers,
    invoices,
    monthlySummary,
    monthlySummaries,
    loading,
    error,
    importResults,
    importProgress,

    // Acciones de proveedores
    loadSuppliers,
    addSupplier,
    editSupplier,
    removeSupplier,

    // Acciones de facturas
    loadInvoices,
    addInvoice,
    editInvoice,
    updatePaymentStatus,
    removeInvoice,

    // Importación
    importFromExcel,
    cancelImport,
    clearImportResults,

    // Reportes
    loadMonthlySummary,
    loadAllMonthlySummaries,

    // Utilidades
    filterInvoices,
    clearError,

    // Constantes
    INVOICE_TYPES,
    INVOICE_TYPE_LABELS,
    PAYMENT_STATUS,
    PAYMENT_STATUS_LABELS,
    PAYMENT_STATUS_COLORS
  };
};
