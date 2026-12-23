import React, { useState } from 'react';
import { PlusIcon, PencilIcon, CalendarIcon, TrashIcon } from '@heroicons/react/24/outline';

const SuppliersManager = ({ suppliers, onEditSupplier, onAddSupplier, onRemoveSupplier, isLoading = false }) => {
  const [showForm, setShowForm] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    cuit: '',
    cbu: '',
    payment_term_days: 30,
    discount: ''
  });
  const [errors, setErrors] = useState({});
  
  // Estados para paginación
  const [currentPage, setCurrentPage] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(15);
  
  // Estado para búsqueda
  const [searchTerm, setSearchTerm] = useState('');
  
  // Filtrar proveedores por nombre
  const filteredSuppliers = suppliers.filter(supplier =>
    supplier.name.toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  // Calcular paginación con proveedores filtrados
  const totalItems = filteredSuppliers.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = currentPage * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  const currentSuppliers = filteredSuppliers.slice(startIndex, endIndex);
  
  // Reset página cuando cambia el término de búsqueda
  const handleSearchChange = (value) => {
    setSearchTerm(value);
    setCurrentPage(0);
  };

  const handleEdit = (supplier) => {
    // Si ya está editando este proveedor, cerrar el formulario
    if (editingSupplier?.id === supplier.id) {
      setEditingSupplier(null);
      setFormData({
        name: '',
        cuit: '',
        cbu: '',
        payment_term_days: 30,
        discount: ''
      });
      setErrors({});
    } else {
      // Abrir formulario inline para este proveedor
      setEditingSupplier(supplier);
      setFormData({
        name: supplier.name || '',
        cuit: supplier.cuit || '',
        cbu: supplier.cbu || '',
        payment_term_days: supplier.payment_term_days !== undefined && supplier.payment_term_days !== null ? supplier.payment_term_days : 30,
        discount: supplier.discount || ''
      });
      setErrors({});
      setShowForm(false); // NO mostrar el formulario separado
    }
  };

  const handleAdd = () => {
    setEditingSupplier(null);
    setFormData({
      name: '',
      cuit: '',
      cbu: '',
      payment_term_days: 30
    });
    setErrors({});
    setShowForm(true);
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'El nombre del proveedor es obligatorio';
    }

    // CUIT es opcional, pero si se proporciona debe tener el formato correcto
    if (formData.cuit.trim() && !/^\d{2}-\d{8}-\d{1}$/.test(formData.cuit.trim())) {
      newErrors.cuit = 'El CUIT debe tener el formato XX-XXXXXXXX-X';
    }

    if (formData.payment_term_days === '' || formData.payment_term_days === null || formData.payment_term_days === undefined || formData.payment_term_days < 0) {
      newErrors.payment_term_days = 'Los días de pago deben ser 0 o mayor';
    }

    // Validación del descuento por defecto
    if (formData.discount !== '' && formData.discount !== null && formData.discount !== undefined) {
      const discountValue = parseFloat(formData.discount);
      if (isNaN(discountValue) || discountValue < 0 || discountValue > 100) {
        newErrors.discount = 'El descuento debe estar entre 0 y 100%';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    let result;
    if (editingSupplier) {
      result = await onEditSupplier(editingSupplier.id, formData);
    } else {
      result = await onAddSupplier(formData);
    }
    
    if (result.success) {
      setShowForm(false);
      setEditingSupplier(null);
      setFormData({ name: '', cuit: '', cbu: '', payment_term_days: 30 });
      setErrors({});
    } else if (result.error) {
      setErrors({ general: result.error });
    }
  };

  const handleCancel = () => {
    setEditingSupplier(null);
    setShowForm(false);
    setFormData({ name: '', cuit: '', cbu: '', payment_term_days: 30, discount: '' });
    setErrors({});
  };

  const handleRemove = async (supplier) => {
    if (!onRemoveSupplier) return;
    if (!window.confirm(`¿Eliminar el proveedor "${supplier.name}"? Esta acción no se puede deshacer.`)) return;
    const result = await onRemoveSupplier(supplier.id);
    if (!result.success && result.error) {
      setErrors({ general: result.error });
    }
  };

  // Determinar si mostrar el formulario separado (solo para nuevo proveedor)
  const showSeparateForm = showForm && !editingSupplier;

  const handleChange = (e) => {
    const { name, value } = e.target;
    
    if (name === 'payment_term_days') {
      // Manejar específicamente el valor 0 y valores vacíos
      const numValue = value === '' ? '' : parseInt(value);
      setFormData(prev => ({
        ...prev,
        [name]: isNaN(numValue) ? 0 : numValue
      }));
    } else if (name === 'discount') {
      // Manejar el descuento permitiendo decimales
      const numValue = value === '' ? '' : parseFloat(value);
      setFormData(prev => ({
        ...prev,
        [name]: isNaN(numValue) ? '' : numValue
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value
      }));
    }
    
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const formatCuit = (value) => {
    const numbers = value.replace(/\D/g, '');
    const limited = numbers.slice(0, 11);
    
    if (limited.length <= 2) {
      return limited;
    } else if (limited.length <= 10) {
      return `${limited.slice(0, 2)}-${limited.slice(2)}`;
    } else {
      return `${limited.slice(0, 2)}-${limited.slice(2, 10)}-${limited.slice(10)}`;
    }
  };

  const handleCuitChange = (e) => {
    const formatted = formatCuit(e.target.value);
    setFormData(prev => ({ ...prev, cuit: formatted }));
    
    if (errors.cuit) {
      setErrors(prev => ({ ...prev, cuit: '' }));
    }
  };

  if (showSeparateForm) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-lg font-medium text-white">
            Nuevo Proveedor
          </h4>
        </div>

        {errors.general && (
          <div className="p-3 bg-red-900 border border-red-700 rounded-md">
            <p className="text-sm text-red-300">{errors.general}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nombre */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-300 mb-1">
              Nombre del Proveedor *
            </label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              disabled={isLoading}
              className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white
                ${errors.name ? 'border-red-400' : 'border-gray-600'}`}
              placeholder="Ej: Proveedor SA"
            />
            {errors.name && (
              <p className="mt-1 text-sm text-red-400">{errors.name}</p>
            )}
          </div>

          {/* CUIT */}
          <div>
            <label htmlFor="cuit" className="block text-sm font-medium text-gray-300 mb-1">
              CUIT (opcional)
            </label>
            <input
              type="text"
              id="cuit"
              name="cuit"
              value={formData.cuit}
              onChange={handleCuitChange}
              disabled={isLoading}
              className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white
                ${errors.cuit ? 'border-red-400' : 'border-gray-600'}`}
              placeholder="XX-XXXXXXXX-X (opcional)"
              maxLength={13}
            />
            {errors.cuit && (
              <p className="mt-1 text-sm text-red-400">{errors.cuit}</p>
            )}
          </div>

          {/* Días de Pago */}
          <div>
            <label htmlFor="payment_term_days" className="block text-sm font-medium text-gray-300 mb-1">
              Días para Vencimiento *
            </label>
            <input
              type="number"
              id="payment_term_days"
              name="payment_term_days"
              value={formData.payment_term_days}
              onChange={handleChange}
              disabled={isLoading}
              min="0"
              max="365"
              className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white
                ${errors.payment_term_days ? 'border-red-400' : 'border-gray-600'}`}
              placeholder="30"
            />
            {errors.payment_term_days && (
              <p className="mt-1 text-sm text-red-400">{errors.payment_term_days}</p>
            )}
            <p className="mt-1 text-xs text-gray-400">
              Días después de la fecha de la factura para considerar vencida (0 = inmediato)
            </p>
          </div>

          {/* CBU */}
          <div>
            <label htmlFor="cbu" className="block text-sm font-medium text-gray-300 mb-1">
              CBU (opcional)
            </label>
            <input
              type="text"
              id="cbu"
              name="cbu"
              value={formData.cbu}
              onChange={handleChange}
              disabled={isLoading}
              maxLength={22}
              className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white font-mono
                ${errors.cbu ? 'border-red-400' : 'border-gray-600'}`}
              placeholder="XXXXXXXXXXXXXXXXXXXXXXXX"
            />
            {errors.cbu && (
              <p className="mt-1 text-sm text-red-400">{errors.cbu}</p>
            )}
            <p className="mt-1 text-xs text-gray-400">
              Clave Bancaria Uniforme para transferencias (22 dígitos)
            </p>
          </div>

          {/* Botones */}
          <div className="flex gap-2 pt-4">
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? 'Guardando...' : 'Crear'}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={isLoading}
              className="flex-1 bg-gray-500 hover:bg-gray-600 text-white py-2 px-4 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {errors.general && (
        <div className="p-3 bg-red-900/50 border border-red-700 rounded-md">
          <p className="text-sm text-red-300">{errors.general}</p>
          <button
            onClick={() => setErrors(prev => ({ ...prev, general: '' }))}
            className="mt-2 text-xs text-red-400 hover:text-red-300 underline"
          >
            Cerrar
          </button>
        </div>
      )}
      {/* Header con botón de nuevo proveedor */}
      <div className="flex justify-between items-center">
        <h4 className="text-lg font-medium text-white">
          Proveedores ({suppliers.length})
        </h4>
        <button
          onClick={handleAdd}
          disabled={isLoading}
          className="bg-blue-600 hover:bg-blue-700 text-white py-1.5 px-3 rounded-md text-sm flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <PlusIcon className="h-4 w-4" />
          Nuevo Proveedor
        </button>
      </div>

      {/* Barra de búsqueda */}
      <div className="flex items-center gap-3">
        <div className="flex-1 relative">
          <input
            type="text"
            placeholder="Buscar proveedor por nombre..."
            value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full px-4 py-2 pl-10 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
          <svg
            className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          {searchTerm && (
            <button
              onClick={() => handleSearchChange('')}
              className="absolute right-3 top-2.5 text-gray-400 hover:text-white"
              title="Limpiar búsqueda"
            >
              ✕
            </button>
          )}
        </div>
        {searchTerm && (
          <span className="text-sm text-gray-400 whitespace-nowrap">
            {totalItems} resultado{totalItems !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Lista de Proveedores */}
      {suppliers.length === 0 ? (
        <div className="p-6 text-center text-gray-400 bg-gray-700 rounded-md">
          <p className="text-base mb-2">No hay proveedores registrados</p>
          <p className="text-sm">Haz clic en "Nuevo Proveedor" para agregar uno</p>
        </div>
      ) : filteredSuppliers.length === 0 ? (
        <div className="p-6 text-center text-gray-400 bg-gray-700 rounded-md">
          <p className="text-base mb-2">No se encontraron proveedores</p>
          <p className="text-sm">No hay proveedores que coincidan con "{searchTerm}"</p>
          <button
            onClick={() => handleSearchChange('')}
            className="mt-3 text-blue-400 hover:text-blue-300 text-sm underline"
          >
            Limpiar búsqueda
          </button>
        </div>
      ) : (
        <div className="bg-gray-700 border border-gray-600 rounded-md overflow-hidden">
          {/* Encabezados de la tabla */}
          <div className="grid grid-cols-12 gap-3 px-3 py-2 bg-gray-600 border-b border-gray-500 font-medium text-gray-300 text-xs">
            <div className="col-span-3">Nombre</div>
            <div className="col-span-2">CUIT</div>
            <div className="col-span-2">Días de Pago</div>
            <div className="col-span-1">Descuento %</div>
            <div className="col-span-2">CBU</div>
            <div className="col-span-2 text-right">Acciones</div>
          </div>

          {/* Filas de la tabla */}
          {currentSuppliers.map((supplier) => {
            const isEditing = editingSupplier?.id === supplier.id;
            
            return (
              <div key={supplier.id}>
                {/* Fila del proveedor */}
                <div className={`grid grid-cols-12 gap-3 px-3 py-2 items-center border-b border-gray-600 transition-colors ${isEditing ? 'bg-gray-650' : 'hover:bg-gray-600'}`}>
                  {/* Nombre */}
                  <div className="col-span-3">
                    <span className="font-medium text-white text-xs">
                      {supplier.name}
                    </span>
                  </div>

                  {/* CUIT */}
                  <div className="col-span-2">
                    <span className="text-xs text-gray-300">
                      {supplier.cuit || '-'}
                    </span>
                  </div>

                  {/* Días de Pago */}
                  <div className="col-span-2">
                    <div className="flex items-center gap-1 text-xs text-gray-300">
                      <CalendarIcon className="h-3 w-3" />
                      <span>{supplier.payment_term_days} días</span>
                    </div>
                  </div>

                  {/* Descuento % */}
                  <div className="col-span-1">
                    <span className="text-xs text-gray-300">
                      {supplier.discount ? `${supplier.discount}%` : '-'}
                    </span>
                  </div>

                  {/* CBU */}
                  <div className="col-span-2">
                    <span className="text-xs text-gray-300 font-mono truncate block">
                      {supplier.cbu || '-'}
                    </span>
                  </div>

                  {/* Acciones */}
                  <div className="col-span-2 text-right flex items-center justify-end gap-1">
                    <button
                      onClick={() => handleEdit(supplier)}
                      disabled={isLoading}
                      className={`${
                        isEditing
                          ? 'bg-gray-500 hover:bg-gray-600 border-gray-400 text-white'
                          : 'bg-transparent text-blue-400 hover:bg-blue-900 border-blue-400 hover:border-blue-300'
                      } border py-0.5 px-2 rounded text-xs flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex`}
                    >
                      <PencilIcon className="h-3 w-3" />
                      {isEditing ? 'Cerrar' : 'Editar'}
                    </button>
                    {supplier.invoice_count === 0 && onRemoveSupplier && (
                      <button
                        onClick={() => handleRemove(supplier)}
                        disabled={isLoading}
                        className="bg-transparent text-red-400 hover:bg-red-900/30 border border-red-400/50 hover:border-red-400 py-0.5 px-2 rounded text-xs flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        title="Eliminar proveedor (solo si no tiene facturas)"
                      >
                        <TrashIcon className="h-3 w-3" />
                        Eliminar
                      </button>
                    )}
                  </div>
                </div>

                {/* Formulario de edición expandible */}
                {isEditing && (
                  <div className="p-4 bg-gray-600 border-t border-gray-500">
                    <form onSubmit={handleSubmit} className="space-y-3">
                      {errors.general && (
                        <div className="p-3 bg-red-900 border border-red-700 rounded-md">
                          <p className="text-sm text-red-300">{errors.general}</p>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {/* Nombre */}
                        <div>
                          <label htmlFor="name" className="block text-xs font-medium text-gray-300 mb-1">
                            Nombre del Proveedor *
                          </label>
                          <input
                            type="text"
                            id="name"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            disabled={isLoading}
                            autoFocus
                            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white
                              ${errors.name ? 'border-red-400' : 'border-gray-600'}`}
                            placeholder="Ej: Proveedor SA"
                          />
                          {errors.name && (
                            <p className="mt-1 text-xs text-red-400">{errors.name}</p>
                          )}
                        </div>

                        {/* CUIT */}
                        <div>
                          <label htmlFor="cuit" className="block text-xs font-medium text-gray-300 mb-1">
                            CUIT (opcional)
                          </label>
                          <input
                            type="text"
                            id="cuit"
                            name="cuit"
                            value={formData.cuit}
                            onChange={handleCuitChange}
                            disabled={isLoading}
                            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white
                              ${errors.cuit ? 'border-red-400' : 'border-gray-600'}`}
                            placeholder="XX-XXXXXXXX-X"
                            maxLength={13}
                          />
                          {errors.cuit && (
                            <p className="mt-1 text-xs text-red-400">{errors.cuit}</p>
                          )}
                        </div>

                        {/* Días de Pago */}
                        <div>
                          <label htmlFor="payment_term_days" className="block text-xs font-medium text-gray-300 mb-1">
                            Días de Vencimiento *
                          </label>
                          <input
                            type="number"
                            id="payment_term_days"
                            name="payment_term_days"
                            value={formData.payment_term_days}
                            onChange={handleChange}
                            disabled={isLoading}
                            min="0"
                            max="365"
                            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white
                              ${errors.payment_term_days ? 'border-red-400' : 'border-gray-600'}`}
                            placeholder="30"
                          />
                          {errors.payment_term_days && (
                            <p className="mt-1 text-xs text-red-400">{errors.payment_term_days}</p>
                          )}
                        </div>

                        {/* CBU */}
                        <div>
                          <label htmlFor="cbu" className="block text-xs font-medium text-gray-300 mb-1">
                            CBU (opcional)
                          </label>
                          <input
                            type="text"
                            id="cbu"
                            name="cbu"
                            value={formData.cbu}
                            onChange={handleChange}
                            disabled={isLoading}
                            maxLength={22}
                            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white font-mono
                              ${errors.cbu ? 'border-red-400' : 'border-gray-600'}`}
                            placeholder="XXXXXXXXXXXXXXXXXXXXXXXX"
                          />
                          {errors.cbu && (
                            <p className="mt-1 text-xs text-red-400">{errors.cbu}</p>
                          )}
                        </div>

                        {/* Descuento por Defecto */}
                        <div>
                          <label htmlFor="discount" className="block text-xs font-medium text-gray-300 mb-1">
                            Descuento por Defecto (%)
                          </label>
                          <input
                            type="number"
                            id="discount"
                            name="discount"
                            value={formData.discount || ''}
                            onChange={handleChange}
                            disabled={isLoading}
                            min="0"
                            max="100"
                            step="0.01"
                            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-700 text-white
                              ${errors.discount ? 'border-red-400' : 'border-gray-600'}`}
                            placeholder="0.00"
                          />
                          {errors.discount && (
                            <p className="mt-1 text-xs text-red-400">{errors.discount}</p>
                          )}
                        </div>
                      </div>

                      {/* Botones */}
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={handleCancel}
                          disabled={isLoading}
                          className="bg-gray-500 hover:bg-gray-600 text-white py-2 px-4 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={isLoading}
                          className="bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          {isLoading ? 'Guardando...' : 'Actualizar'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Controles de paginación */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-gray-700 border border-gray-600 rounded-md p-3">
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-300">Mostrar</span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(0);
              }}
              className="px-2 py-1 border border-gray-600 rounded-md bg-gray-800 text-white text-sm"
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span className="text-sm text-gray-300">por página</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(0)}
              disabled={currentPage === 0}
              className="px-2 py-1 text-sm bg-gray-600 hover:bg-gray-500 text-white rounded disabled:opacity-50 disabled:cursor-not-allowed"
              title="Primera página"
            >
              ⏮
            </button>
            <button
              onClick={() => setCurrentPage(Math.max(0, currentPage - 1))}
              disabled={currentPage === 0}
              className="px-2 py-1 text-sm bg-gray-600 hover:bg-gray-500 text-white rounded disabled:opacity-50 disabled:cursor-not-allowed"
              title="Anterior"
            >
              ◀
            </button>
            
            <span className="text-sm text-gray-300 px-3">
              Página {currentPage + 1} de {totalPages}
            </span>
            
            <button
              onClick={() => setCurrentPage(Math.min(totalPages - 1, currentPage + 1))}
              disabled={currentPage >= totalPages - 1}
              className="px-2 py-1 text-sm bg-gray-600 hover:bg-gray-500 text-white rounded disabled:opacity-50 disabled:cursor-not-allowed"
              title="Siguiente"
            >
              ▶
            </button>
            <button
              onClick={() => setCurrentPage(totalPages - 1)}
              disabled={currentPage >= totalPages - 1}
              className="px-2 py-1 text-sm bg-gray-600 hover:bg-gray-500 text-white rounded disabled:opacity-50 disabled:cursor-not-allowed"
              title="Última página"
            >
              ⏭
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuppliersManager;
