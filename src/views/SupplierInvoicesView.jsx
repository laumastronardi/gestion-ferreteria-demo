import React, { Suspense, useState, useEffect, useRef } from 'react';
import { useSupplierInvoices } from '../hooks/useSupplierInvoices';
import { LoadingSpinner, ErrorMessage } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import ImportResults from '../components/suppliers/ImportResults';
import ErrorCorrectionWizard from '../components/suppliers/ErrorCorrectionWizard';
import SupplierInvoiceList from '../components/suppliers/SupplierInvoiceList';
import SupplierInvoiceEditForm from '../components/suppliers/SupplierInvoiceEditForm';
import QuickInvoiceForm from '../components/suppliers/QuickInvoiceForm';
import { getCurrentDateString, formatDateToISO, addDays } from '../utils/dateTime';
import { checkForDuplicateInvoice } from '../services/api/suppliersApi';
import { lazyWithReload } from '../utils/lazyWithReload';

// Trae la librería de Excel, que pesa: se baja recién al importar.
const ExcelImporter = lazyWithReload(() => import('../components/suppliers/ExcelImporter'));

export default function SupplierInvoicesView() {
  const {
    suppliers,
    invoices,
    loading,
    error,
    importResults,
    importProgress,
    importFromExcel,
    clearImportResults,
    loadInvoices,
    loadSuppliers,
    addInvoice,
    editInvoice,
    updatePaymentStatus,
    addSupplier,
    editSupplier,
    removeInvoice,
    INVOICE_TYPE_LABELS
  } = useSupplierInvoices();

  const isFirstRender = useRef(true);
  const [showExcelImporter, setShowExcelImporter] = useState(false);
  const [showImportResults, setShowImportResults] = useState(false);
  const [showErrorCorrection, setShowErrorCorrection] = useState(false);
  const [showNewInvoiceForm, setShowNewInvoiceForm] = useState(false);
  const [showQuickForm, setShowQuickForm] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [lastInvoiceData, setLastInvoiceData] = useState(null);
  
  // Calcular fecha de hace 60 días
  const getLast60DaysFilter = () => {
    const today = new Date();
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(today.getDate() - 60);
    
    const startDate = formatDateToISO(sixtyDaysAgo);
    const endDate = formatDateToISO(today);
    
    return {
      startDate: startDate,
      endDate: endDate
    };
  };

  const [filters, setFilters] = useState({
    supplierId: null,
    invoiceType: null,
    month: null,
    year: null,
    ...getLast60DaysFilter() // Aplicar filtro de últimos 60 días por defecto
  });

  // Shortcut global para formulario rápido
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey && e.key === 'n') {
        e.preventDefault();
        handleQuickInvoice();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Manejar tecla Escape para cerrar modales
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showNewInvoiceForm) {
          setShowNewInvoiceForm(false);
        } else if (showQuickForm) {
          setShowQuickForm(false);
        } else if (showExcelImporter) {
          setShowExcelImporter(false);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showNewInvoiceForm, showQuickForm, showExcelImporter]);

  // Bloquear scroll del fondo cuando hay modales abiertos
  useEffect(() => {
    const hasModalOpen = showNewInvoiceForm || showQuickForm || showExcelImporter;
    
    if (hasModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }

    // Cleanup al desmontar
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [showNewInvoiceForm, showQuickForm, showExcelImporter]);

  useEffect(() => {
    loadInvoices(filters); // Cargar con filtros iniciales (últimos 60 días)
    loadSuppliers();
  }, []); // Solo una vez al montar

  // Efecto separado para manejar cambios en filtros con debounce
  useEffect(() => {
    // Saltar el primer render
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    
    // Hay filtros activos - usar debounce, si no hay filtros ejecutar inmediatamente
    const hasActiveFilters = Object.values(filters).some(value => value !== null && value !== undefined && value !== '');
    
    if (hasActiveFilters) {
      const timeoutId = setTimeout(() => {
        loadInvoices(filters);
      }, 300);
      return () => clearTimeout(timeoutId);
    } else {
      // Filtros fueron limpiados - ejecutar inmediatamente
      loadInvoices(filters);
    }
  }, [filters]);

  useEffect(() => {
    if (importResults && importResults.errors?.length > 0) {
      setShowImportResults(true);
      setShowExcelImporter(false);
    }
  }, [importResults]);

  const handleExcelImport = async (excelData) => {
    const result = await importFromExcel(excelData);
    if (result.success) {
      setShowExcelImporter(false);
      if (result.data?.errors?.length > 0) {
        setShowImportResults(true);
      }
    }
  };

  const handleCorrectErrors = () => {
    setShowImportResults(false);
    setShowErrorCorrection(true);
  };

  const handleErrorCorrectionComplete = () => {
    setShowErrorCorrection(false);
    clearImportResults();
    loadInvoices(filters); // Recargar datos
  };

  const verifyNoDuplicateInvoice = async (supplierId, invoiceNumber, invoiceDate) => {
    if (!invoiceNumber || !invoiceDate) return;
    const dupCheck = await checkForDuplicateInvoice(supplierId, invoiceNumber, invoiceDate);
    if (dupCheck.data) {
      throw new Error(
        `Ya existe una factura N° ${invoiceNumber} para este proveedor con fecha ${invoiceDate}.`
      );
    }
  };

  const handleNewInvoice = () => {
    setShowNewInvoiceForm(true);
  };

  const handleQuickInvoice = () => {
    setShowQuickForm(true);
  };

  const handleSaveInvoice = async (invoiceData, newSupplierName) => {
    try {
      let supplierId = invoiceData.supplier_id;
      
      // Solo crear un nuevo proveedor si NO hay supplier_id y SÍ hay newSupplierName
      if (!supplierId && newSupplierName && newSupplierName.trim()) {
        // Verificar si el proveedor ya existe
        const existingSupplier = suppliers.find(s => 
          s.name.toLowerCase().trim() === newSupplierName.toLowerCase().trim()
        );
        
        if (existingSupplier) {
          // Si ya existe, usar el ID existente
          supplierId = existingSupplier.id;
        } else {
          // Si no existe, crear nuevo proveedor
          const supplierResult = await addSupplier({ 
            name: newSupplierName.trim(),
            active: true 
          });
          
          if (!supplierResult.success) {
            throw new Error(supplierResult.error || 'Error al crear el proveedor');
          }
          
          supplierId = supplierResult.data.id;
        }
      }
      
      // Si aún no hay supplier_id, buscar por nombre
      if (!supplierId && invoiceData.supplier_name) {
        const supplierByName = suppliers.find(s => 
          s.name.toLowerCase().trim() === invoiceData.supplier_name.toLowerCase().trim()
        );
        if (supplierByName) {
          supplierId = supplierByName.id;
        }
      }
      
      // Validar que tenemos un supplier_id
      if (!supplierId) {
        throw new Error('No se pudo determinar el proveedor. Por favor, selecciona un proveedor válido.');
      }
      
      // Verificar duplicado al crear factura nueva
      if (!editingInvoice) {
        await verifyNoDuplicateInvoice(supplierId, invoiceData.invoice_number, invoiceData.invoice_date);
      }

      // Crear o actualizar la factura
      let result;
      if (editingInvoice) {
        // Editar factura existente
        result = await editInvoice(editingInvoice.id, {
          ...invoiceData,
          supplier_id: supplierId
        });
      } else {
        // Crear nueva factura
        result = await addInvoice({
          ...invoiceData,
          supplier_id: supplierId
        });
      }
      
      if (result.success) {
        // Guardar datos de la última factura para el formulario rápido
        setLastInvoiceData({
          supplier_id: supplierId,
          supplier_name: newSupplierName || suppliers.find(s => s.id === supplierId)?.name || '',
          iva_percentage: invoiceData.iva_percentage,
          apply_gross_income: invoiceData.apply_gross_income
        });
        
        setShowNewInvoiceForm(false);
        setShowQuickForm(false);
        setEditingInvoice(null); // Limpiar estado de edición
        loadInvoices(filters); // Recargar la lista
        return true; // Indicar éxito
      } else {
        throw new Error(result.error || 'Error al guardar la factura');
      }
    } catch (error) {
      console.error('Error al guardar factura:', error);
      alert('Error al guardar la factura: ' + error.message);
      return false; // Indicar fallo
    }
  };

  // Handler específico para el formulario rápido que no cierra el modal
  const handleSaveQuickInvoice = async (invoiceData, newSupplierName) => {
    try {
      let supplierId = invoiceData.supplier_id;
      
      // Solo crear un nuevo proveedor si NO hay supplier_id y SÍ hay newSupplierName
      if (!supplierId && newSupplierName && newSupplierName.trim()) {
        // Verificar si el proveedor ya existe
        const existingSupplier = suppliers.find(s => 
          s.name.toLowerCase().trim() === newSupplierName.toLowerCase().trim()
        );
        
        if (existingSupplier) {
          // Si ya existe, usar el ID existente
          supplierId = existingSupplier.id;
        } else {
          // Si no existe, crear nuevo proveedor
          const supplierResult = await addSupplier({ 
            name: newSupplierName.trim(),
            active: true 
          });
          
          if (!supplierResult.success) {
            throw new Error(supplierResult.error || 'Error al crear el proveedor');
          }
          
          supplierId = supplierResult.data.id;
        }
      }
      
      // Si aún no hay supplier_id, buscar por nombre
      if (!supplierId && invoiceData.supplier_name) {
        const supplierByName = suppliers.find(s => 
          s.name.toLowerCase().trim() === invoiceData.supplier_name.toLowerCase().trim()
        );
        if (supplierByName) {
          supplierId = supplierByName.id;
        }
      }
      
      // Validar que tenemos un supplier_id
      if (!supplierId) {
        throw new Error('No se pudo determinar el proveedor. Por favor, selecciona un proveedor válido.');
      }
      
      // Verificar duplicado
      await verifyNoDuplicateInvoice(supplierId, invoiceData.invoice_number, invoiceData.invoice_date);

      // Crear nueva factura
      const result = await addInvoice({
        ...invoiceData,
        supplier_id: supplierId
      });
      
      if (result.success) {
        // Guardar datos de la última factura para el formulario rápido
        setLastInvoiceData({
          supplier_id: supplierId,
          supplier_name: newSupplierName || suppliers.find(s => s.id === supplierId)?.name || '',
          iva_percentage: invoiceData.iva_percentage,
          apply_gross_income: invoiceData.apply_gross_income
        });
        
        loadInvoices(filters); // Recargar la lista
        return true; // Indicar éxito
      } else {
        throw new Error(result.error || 'Error al guardar la factura');
      }
    } catch (error) {
      console.error('Error al guardar factura:', error);
      alert('Error al guardar la factura: ' + error.message);
      return false; // Indicar fallo
    }
  };

  const handleEditInvoice = (invoice) => {
    setEditingInvoice(invoice);
    setShowNewInvoiceForm(true);
  };

  const handleDeleteInvoice = async (invoiceId) => {
    if (window.confirm('¿Estás seguro de que quieres eliminar esta factura?')) {
      try {
        const result = await removeInvoice(invoiceId);
        if (result.success) {
          // La factura se eliminó exitosamente, recargar la lista
          loadInvoices(filters);
        } else {
          console.error('Error al eliminar factura:', result.error);
        }
      } catch (error) {
        console.error('Error al eliminar factura:', error);
      }
    }
  };

  const handleUpdatePaymentStatus = async (invoiceId, updateData) => {
    try {
      const result = await updatePaymentStatus(invoiceId, updateData);
      if (result.success) {
        // La factura se actualizó exitosamente sin recargar toda la página
      } else {
        console.error('Error al actualizar estado de pago:', result.error);
        alert('Error al actualizar el estado de pago: ' + result.error);
      }
    } catch (error) {
      console.error('Error al actualizar estado de pago:', error);
      alert('Error al actualizar el estado de pago: ' + error.message);
    }
  };

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  return (
    <>
      <div className="py-2 px-6 mb-2">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Facturas de Proveedores
        </h1>

      {/* Componentes modales */}
      {showExcelImporter && (
        <Suspense fallback={<LoadingSpinner size="lg" />}>
          <ExcelImporter
            onImport={handleExcelImport}
            onClose={() => setShowExcelImporter(false)}
            loading={loading}
            progress={importProgress}
          />
        </Suspense>
      )}

      {showImportResults && importResults && (
        <ImportResults
          results={importResults}
          onClose={() => setShowImportResults(false)}
          onCorrectErrors={handleCorrectErrors}
        />
      )}

      {showErrorCorrection && importResults && (
        <ErrorCorrectionWizard
          errors={importResults.errors || []}
          onCorrect={handleErrorCorrectionComplete}
          onClose={() => setShowErrorCorrection(false)}
        />
      )}

      {/* Estado de carga */}
      {loading && (
        <div className="flex justify-center items-center py-8">
          <LoadingSpinner size="lg" />
          <span className="ml-2 text-gray-600">Cargando facturas...</span>
        </div>
      )}

      {/* Mensajes de error */}
      {error && (
        <ErrorMessage message={error} className="mb-6" />
      )}
      </div>

      {/* Lista de facturas - Fuera del contenedor con padding para usar todo el ancho */}
      <div className="mx-4 mb-6">
        <SupplierInvoiceList
          invoices={invoices}
          suppliers={suppliers}
          loading={loading}
          filters={filters}
          onFilterChange={handleFilterChange}
          onEdit={handleEditInvoice}
          onDelete={handleDeleteInvoice}
          onUpdatePaymentStatus={handleUpdatePaymentStatus}
          invoiceTypeLabels={INVOICE_TYPE_LABELS}
          onShowExcelImporter={() => setShowExcelImporter(true)}
          onQuickInvoice={handleQuickInvoice}
          onNewInvoice={handleNewInvoice}
        />
      </div>

      <div className="p-6">
      {/* Modal de nueva factura */}
      {showNewInvoiceForm && (
        <SupplierInvoiceEditForm
          suppliers={suppliers}
          onSave={handleSaveInvoice}
          onClose={() => {
            setShowNewInvoiceForm(false);
            setEditingInvoice(null);
          }}
          loading={loading}
          invoice={editingInvoice}
        />
      )}

      {/* Modal de carga rápida */}
      {showQuickForm && (
        <QuickInvoiceForm
          suppliers={suppliers}
          onSave={handleSaveQuickInvoice}
          onClose={() => setShowQuickForm(false)}
          loading={loading}
          lastInvoiceData={lastInvoiceData}
        />
      )}
      </div>
    </>
  );
}
