import React, { Suspense, useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowPathIcon,
  DocumentArrowUpIcon,
  Square3Stack3DIcon,
  PlusIcon
} from '@heroicons/react/24/outline';
import { useDailySales } from '../hooks/useDailySales';
import { LoadingSpinner, ErrorMessage } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import DailySalesLedger from '../components/sales/DailySalesLedger';
import DailySalesForm from '../components/sales/DailySalesForm';
import BulkSalesForm from '../components/sales/BulkSalesForm';
import { lazyWithReload } from '../utils/lazyWithReload';

// Trae la librería de Excel, que pesa: se baja recién al importar.
const DailySalesImporter = lazyWithReload(() => import('../components/sales/DailySalesImporter'));

export default function DailySalesView() {
  const {
    sales,
    loading,
    error,
    loadSales,
    addSale,
    addBulkSales,
    editSale,
    removeSale,
    importFromExcel,
    PAYMENT_METHOD_LABELS,
    CARD_TYPE_LABELS
  } = useDailySales();


  const [showImporter, setShowImporter] = useState(false);
  const [showBulkForm, setShowBulkForm] = useState(false);
  const [editingSale, setEditingSale] = useState(null);
  const [showEditForm, setShowEditForm] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addFormInitialDate, setAddFormInitialDate] = useState(null);
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    paymentMethod: ''
  });

  const refreshAll = useCallback(() => {
    loadSales(filters);
  }, [filters]);

  useEffect(() => {
    refreshAll();
  }, [filters]);



  const handleDeleteSale = async (id) => {
    const result = await removeSale(id);
    if (result.success) {
      // Recargar datos
      loadSales(filters);
    }
    return result;
  };

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  const handleEditSale = (sale) => {
    setEditingSale(sale);
    setShowEditForm(true);
  };

  const handleSaveEditedSale = async (saleData) => {
    if (!editingSale) return { success: false, error: 'No sale to edit' };

    const result = await editSale(editingSale.id, saleData);

    if (result.success) {
      setShowEditForm(false);
      setEditingSale(null);
      // Recargar datos
      loadSales(filters);
    }

    return result;
  };

  const handleAddSale = async (saleData) => {
    const result = await addSale(saleData);

    if (result.success) {
      setShowAddForm(false);
      setAddFormInitialDate(null);
      loadSales(filters);
    }

    return result;
  };

  const handleAddForDate = (date) => {
    setAddFormInitialDate(date);
    setShowAddForm(true);
  };

  const handleImportSales = async (salesData) => {
    const result = await importFromExcel(salesData);

    if (result.success) {
      // Recargar datos
      loadSales(filters);
    }

    return result;
  };

  const handleBulkSales = async (salesData) => {
    const result = await addBulkSales(salesData);

    if (result.success) {
      loadSales(filters);
    }

    return result;
  };

  const handleLoadExistingSales = async (date) => {
    try {


      // Importar la función getDailySales directamente
      const { getDailySales } = await import('../services/dailySalesApi');

      // Filtrar las ventas por la fecha específica
      const dateFilters = {
        startDate: date,
        endDate: date,
        paymentMethod: ''
      };


      // Cargar ventas para esa fecha específica
      const result = await getDailySales(dateFilters);

      // Extraer el array de datos del resultado
      const existingSales = result?.data || [];


      return existingSales;
    } catch (error) {
      console.error('❌ Error loading existing sales:', error);
      return [];
    }
  };

  if (loading && !sales.length) {
    return (
      <div className="max-w-7xl mx-auto">
        <LoadingSpinner />
      </div>
    );
  }

  if (error && !sales.length) {
    return (
      <div className="max-w-7xl mx-auto">
        <ErrorMessage message={error} />
      </div>
    );
  }

  return (
    <div className="mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">
            Ventas Diarias
          </h1>
          <p className="text-gray-400 mt-1">
            Gestión de ventas por método de pago
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/clover-sync"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-gray-600 text-gray-300 hover:bg-gray-700 transition-colors text-sm"
            title="Las ventas con tarjeta y QR se importan desde la terminal"
          >
            <ArrowPathIcon className="w-4 h-4" />
            Sincronización Clover
          </Link>
          <Button
            onClick={() => { setAddFormInitialDate(null); setShowAddForm(true); }}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white"
          >
            <PlusIcon className="w-4 h-4" />
            Nueva Venta
          </Button>
          <Button
            onClick={() => setShowImporter(true)}
            variant="outline"
            className="inline-flex items-center gap-2 border-green-400 text-green-400 hover:bg-green-900"
          >
            <DocumentArrowUpIcon className="w-4 h-4" />
            Importar Excel
          </Button>
          <Button
            onClick={() => setShowBulkForm(true)}
            className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white"
          >
            <Square3Stack3DIcon className="w-4 h-4" />
            Carga en Lote
          </Button>
        </div>
      </div>

      {/* Tabla de ventas por día */}
      <DailySalesLedger
        sales={sales}
        loading={loading}
        filters={filters}
        onFilterChange={handleFilterChange}
        onEdit={handleEditSale}
        onDelete={handleDeleteSale}
        onAddForDate={handleAddForDate}
        paymentMethodLabels={PAYMENT_METHOD_LABELS}
      />

      {/* Modal de importación */}
      {showImporter && (
        <Suspense fallback={<LoadingSpinner size="lg" />}>
          <DailySalesImporter
            onImport={handleImportSales}
            onClose={() => setShowImporter(false)}
            paymentMethods={PAYMENT_METHOD_LABELS}
          />
        </Suspense>
      )}

      {/* Modal de carga en lote */}
      {showBulkForm && (
        <BulkSalesForm
          onSave={handleBulkSales}
          onClose={() => setShowBulkForm(false)}
          onLoadExistingSales={handleLoadExistingSales}
          paymentMethods={PAYMENT_METHOD_LABELS}
          cardTypes={CARD_TYPE_LABELS}
        />
      )}

      {/* Modal de edición de venta */}
      {showEditForm && editingSale && (
        <DailySalesForm
          sale={editingSale}
          onSave={handleSaveEditedSale}
          onClose={() => {
            setShowEditForm(false);
            setEditingSale(null);
          }}
          paymentMethods={PAYMENT_METHOD_LABELS}
          cardTypes={CARD_TYPE_LABELS}
        />
      )}

      {/* Modal de alta de venta individual */}
      {showAddForm && (
        <DailySalesForm
          sale={null}
          initialDate={addFormInitialDate}
          onSave={handleAddSale}
          onClose={() => {
            setShowAddForm(false);
            setAddFormInitialDate(null);
          }}
          paymentMethods={PAYMENT_METHOD_LABELS}
          cardTypes={CARD_TYPE_LABELS}
        />
      )}
    </div>
  );
}
