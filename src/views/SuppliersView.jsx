import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupplierInvoices } from '../hooks/useSupplierInvoices';
import { Card, LoadingSpinner, ErrorMessage } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import SuppliersManager from '../components/suppliers/SuppliersManager';

export default function SuppliersView() {
  const navigate = useNavigate();
  const {
    suppliers,
    loading,
    error,
    addSupplier,
    editSupplier,
    removeSupplier,
    loadSuppliers,
  } = useSupplierInvoices();

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const handleBack = () => {
    navigate('/supplier-invoices');
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto">
        <LoadingSpinner />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-7xl mx-auto">
        <ErrorMessage message={error} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={handleBack}
            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
            title="Volver a Facturas"
          >
            <ArrowLeftIcon className="h-6 w-6" />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-white">Gestión de Proveedores</h1>
            <p className="text-gray-400 mt-1">Administra tus proveedores y sus condiciones de pago</p>
          </div>
        </div>
      </div>

      {/* Contenido Principal */}
      <Card>
        <SuppliersManager
          suppliers={suppliers}
          onEditSupplier={editSupplier}
          onAddSupplier={addSupplier}
          onRemoveSupplier={removeSupplier}
          isLoading={loading}
        />
      </Card>
    </div>
  );
}
