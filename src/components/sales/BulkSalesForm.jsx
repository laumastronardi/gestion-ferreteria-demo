import React, { useState, useEffect, useRef } from 'react';
import {
  RocketLaunchIcon,
  BanknotesIcon,
  CheckCircleIcon,
  LightBulbIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  XMarkIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormFields';
import { PAYMENT_METHOD_LABELS, CARD_TYPE_LABELS } from '../../services/dailySalesApi';
import { getCurrentDateString, addDays } from '../../utils/dateTime';
import { formatSalesAmount } from './salesFormatting';

/** Presets de un clic: método + tarjeta combinados para carga rápida */
const SALES_PRESETS = [
  { payment_method: 'efectivo', card_type: '', label: 'Efectivo', shortcut: '1' },
  { payment_method: 'debito', card_type: 'visa', label: 'Déb. Visa', shortcut: '2' },
  { payment_method: 'debito', card_type: 'mastercard', label: 'Déb. MC', shortcut: '3' },
  { payment_method: 'credito', card_type: 'visa', label: 'Créd. Visa', shortcut: '4' },
  { payment_method: 'credito', card_type: 'mastercard', label: 'Créd. MC', shortcut: '5' },
  { payment_method: 'transferencia', card_type: '', label: 'Transfer.', shortcut: '6' },
  { payment_method: 'qr_digital', card_type: 'billetera', label: 'QR', shortcut: '7' },
  { payment_method: 'otros', card_type: '', label: 'Otros', shortcut: '8' }
];

const BulkSalesForm = ({
  onSave,
  onClose,
  onLoadExistingSales,
  paymentMethods = PAYMENT_METHOD_LABELS,
  cardTypes = CARD_TYPE_LABELS,
  loading = false
}) => {
  // Estado para el formulario individual
  const [formData, setFormData] = useState({
    date: getCurrentDateString(),
    amount: '',
    payment_method: 'efectivo',
    card_type: ''
  });

  // Estado para las ventas agregadas
  const [sales, setSales] = useState([]);
  const [existingSales, setExistingSales] = useState([]);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [errors, setErrors] = useState({});
  const [saveResult, setSaveResult] = useState(null);


  const amountRef = useRef(null);

  // Auto-focus en el campo de monto al cargar
  useEffect(() => {
    if (amountRef.current) {
      amountRef.current.focus();
    }
  }, []);

  // Cargar ventas existentes cuando cambie la fecha
  useEffect(() => {

    loadExistingSalesForDate(formData.date);
  }, [formData.date, onLoadExistingSales]);

  const loadExistingSalesForDate = async (date) => {
    if (!date || !onLoadExistingSales) {

      return;
    }

    try {

      setLoadingExisting(true);
      const existingSalesData = await onLoadExistingSales(date);


      // Asegurar que siempre trabajamos con un array
      const salesArray = Array.isArray(existingSalesData) ? existingSalesData : (existingSalesData?.data || []);


      setExistingSales(salesArray);

    } catch (error) {
      console.error('BulkSalesForm: Error loading existing sales:', error);
      setExistingSales([]);
    } finally {
      setLoadingExisting(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));

    // Limpiar error del campo cuando el usuario empiece a escribir
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: null }));
    }

    // Si cambia la fecha, actualizar todas las ventas agregadas con la nueva fecha
    if (name === 'date') {
      setSales(prev => prev.map(sale => ({
        ...sale,
        date: value
      })));
    }

    // Si cambia el método de pago, limpiar card_type si no es aplicable
    if (name === 'payment_method') {
      setFormData(prev => ({
        ...prev,
        card_type: shouldShowCardType(value) ? prev.card_type : ''
      }));
    }
  };

  const handlePresetSelect = (preset) => {
    setFormData(prev => ({
      ...prev,
      payment_method: preset.payment_method,
      card_type: preset.card_type || ''
    }));
    if (errors.payment_method) setErrors(prev => ({ ...prev, payment_method: null }));
    amountRef.current?.focus();
  };

  const shouldShowCardType = (paymentMethod) => {
    return ['debito', 'credito', 'qr_digital'].includes(paymentMethod);
  };

  const isPresetSelected = (preset) =>
    formData.payment_method === preset.payment_method &&
    (formData.card_type || '') === (preset.card_type || '');

  const validateSale = (data) => {
    const newErrors = {};

    if (!data.date) {
      newErrors.date = 'La fecha es requerida';
    }

    if (!data.amount || isNaN(parseFloat(data.amount)) || parseFloat(data.amount) <= 0) {
      newErrors.amount = 'El monto debe ser un número válido mayor a 0';
    }

    if (!data.payment_method) {
      newErrors.payment_method = 'El método de pago es requerido';
    }

    return newErrors;
  };

  const formatCurrencyInput = (value) => {
    // Remover caracteres no numéricos excepto punto y coma
    const numericValue = value.replace(/[^0-9.,]/g, '');
    // Reemplazar coma por punto para decimales
    return numericValue.replace(',', '.');
  };

  const handleAddSale = (e) => {
    e.preventDefault();

    const validationErrors = validateSale(formData);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    // Crear nueva venta con ID único temporal
    const newSale = {
      id: Date.now() + Math.random(), // ID temporal único
      ...formData,
      amount: parseFloat(formData.amount)
    };

    // Agregar a la lista
    setSales(prev => [...prev, newSale]);

    // Limpiar el campo de monto pero mantener otros valores
    setFormData(prev => ({
      ...prev,
      amount: ''
    }));

    setErrors({});

    // Focus en el campo de monto para la siguiente entrada
    setTimeout(() => {
      if (amountRef.current) {
        amountRef.current.focus();
      }
    }, 100);
  };

  const handleEditSale = (saleToEdit) => {
    // Cargar los datos de la venta en el formulario
    setFormData({
      date: saleToEdit.date,
      amount: saleToEdit.amount.toString(),
      payment_method: saleToEdit.payment_method,
      card_type: saleToEdit.card_type || ''
    });

    // Remover la venta de la lista (se volverá a agregar al hacer "Agregar")
    setSales(prev => prev.filter(sale => sale.id !== saleToEdit.id));

    // Focus en el campo de monto
    setTimeout(() => {
      if (amountRef.current) {
        amountRef.current.focus();
        amountRef.current.select();
      }
    }, 100);
  };

  const handleRemoveSale = (id) => {
    setSales(prev => prev.filter(s => s.id !== id));
  };

  const handleSaveBulk = async () => {
    setSaveResult(null);

    if (sales.length === 0) {
      setSaveResult({ error: 'Debe agregar al menos una venta' });
      return;
    }

    try {
      // Preparar datos para envío (remover IDs temporales)
      const salesToSave = sales.map(({ id, ...sale }) => sale);
      const currentDate = formData.date;
      const result = await onSave(salesToSave);

      if (result?.success) {
        // Limpiar ventas y reabrir formulario con el día siguiente
        const nextDate = addDays(currentDate, 1) || getCurrentDateString();
        setSaveResult({ count: result.count ?? salesToSave.length });
        setSales([]);
        setFormData({
          date: nextDate,
          amount: '',
          payment_method: 'efectivo',
          card_type: ''
        });
      } else {
        setSaveResult({ error: result?.error || 'Error al guardar las ventas' });
      }
    } catch (error) {
      console.error('Error al guardar ventas:', error);
      setSaveResult({ error: 'Error al guardar las ventas' });
    }
  };

  const calculateTotal = () => {
    return sales.reduce((total, sale) => total + sale.amount, 0);
  };

  // Agrupar ventas por método de pago para mostrar resumen
  const salesByPaymentMethod = () => {
    const grouped = sales.reduce((acc, sale) => {
      const method = sale.payment_method;
      if (!acc[method]) {
        acc[method] = { count: 0, total: 0 };
      }
      acc[method].count++;
      acc[method].total += sale.amount;
      return acc;
    }, {});

    return grouped;
  };

  // Manejo de teclas para agilizar entrada
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleAddSale(e);
    }
    if (e.key === 'Escape') {
      onClose();
    }
    // Alt+1 a Alt+0 para seleccionar tipo de venta (no interfiere con monto)
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const preset = SALES_PRESETS.find(p => p.shortcut === e.key);
      if (preset) {
        e.preventDefault();
        handlePresetSelect(preset);
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-gray-800 rounded-lg max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden my-auto">

        {/* Header */}
        <div className="flex-shrink-0 flex justify-between items-center p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <RocketLaunchIcon className="w-5 h-5" />
            Entrada Múltiple de Ventas
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-200"
            disabled={loading}
            aria-label="Cerrar"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Panel izquierdo - Formulario */}
          <div className="w-1/2 min-h-0 flex-shrink-0 p-6 border-r border-gray-700 overflow-y-auto">
            <h3 className="text-lg font-semibold text-white mb-2">
              Agregar Venta
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              Las ventas con tarjeta y QR se importan solas desde la terminal Clover.
              Acá alcanza con cargar el <strong>efectivo</strong>, que no pasa por la terminal.
            </p>

            <form onSubmit={handleAddSale} className="space-y-4" onKeyDown={handleKeyDown}>
              {/* Fecha */}
              <div>
                <FormField
                  label="Fecha"
                  id="bulk-date"
                  type="date"
                  name="date"
                  required
                  value={formData.date}
                  onChange={handleInputChange}
                  className={errors.date ? 'border-red-500' : ''}
                />
                {errors.date && <p className="text-red-500 text-sm mt-1">{errors.date}</p>}
              </div>

              {/* Tipo de venta - botones de un clic (antes del monto para flujo rápido) */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Tipo de venta (1 clic)
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {SALES_PRESETS.map((preset) => (
                    <button
                      key={`${preset.payment_method}-${preset.card_type || 'x'}`}
                      type="button"
                      onClick={() => handlePresetSelect(preset)}
                      className={`relative px-2 py-2 rounded-md text-sm font-medium transition-colors ${
                        isPresetSelected(preset)
                          ? 'bg-blue-500 text-white ring-2 ring-blue-400'
                          : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                      }`}
                      title={`Alt+${preset.shortcut}`}
                    >
                      <span className="absolute top-0.5 right-1 text-[9px] font-normal opacity-75">{preset.shortcut}</span>
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-1 text-xs text-gray-400">
                  Un clic selecciona método + tarjeta. Alt+1 a Alt+0 para atajos.
                </div>
              </div>

              {/* Monto */}
              <div>
                <label className="block font-semibold mb-1" htmlFor="bulk-amount">
                  Monto <span className="text-red-400">*</span>
                </label>
                {/* FormField no reenvía ref (no usa React.forwardRef): el auto-focus de
                    amountRef se rompería en silencio si este campo se migrara. Queda
                    como input nativo con la clase de foco de FormFields copiada a mano. */}
                <input
                  ref={amountRef}
                  id="bulk-amount"
                  type="text"
                  name="amount"
                  value={formData.amount}
                  onChange={(e) => handleInputChange({
                    target: {
                      name: 'amount',
                      value: formatCurrencyInput(e.target.value)
                    }
                  })}
                  placeholder="0.00"
                  className={`w-full border p-2 rounded bg-gray-700 text-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
                    errors.amount ? 'border-red-500' : 'border-gray-600'
                  }`}
                />
                {errors.amount && <p className="text-red-500 text-sm mt-1">{errors.amount}</p>}
                <div className="mt-1 text-xs text-gray-400">
                  Use punto (.) para decimales. Ej: 1500.50
                </div>
              </div>

              {/* Botón Agregar */}
              <Button
                type="submit"
                className="w-full bg-green-600 hover:bg-green-700 text-white inline-flex items-center justify-center gap-2"
              >
                <PlusIcon className="w-4 h-4" />
                Agregar Venta
              </Button>

              {/* Shortcuts info */}
              <div className="text-xs text-gray-400 text-center flex items-center justify-center gap-1.5">
                <LightBulbIcon className="w-3.5 h-3.5" />
                Ctrl+Enter: Agregar | Tab: Siguiente campo | Esc: Cerrar
              </div>
            </form>
          </div>

          {/* Panel derecho - Lista de ventas y resumen */}
          <div className="w-1/2 min-h-0 flex flex-col flex-shrink-0">
            <div className="flex-shrink-0 p-6 border-b border-gray-700">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-white">
                  Ventas para {formData.date}
                </h3>
                <div className="text-right">
                  <div className="text-sm text-gray-400">Total Nuevas</div>
                  <div className="text-2xl font-bold text-green-400">
                    {formatSalesAmount(calculateTotal())}
                  </div>
                </div>
              </div>

              {/* Mostrar ventas existentes si las hay */}
              {existingSales.length > 0 && (
                <div className="mb-4 p-3 bg-blue-900/20 rounded-lg border border-blue-800">
                  <h4 className="text-sm font-medium text-blue-200 mb-2 flex items-center gap-1.5">
                    <CheckCircleIcon className="w-4 h-4" />
                    Ventas ya guardadas ({existingSales.length})
                  </h4>
                  <div className="text-sm text-blue-300">
                    Total: {formatSalesAmount(existingSales.reduce((sum, sale) => sum + parseFloat(sale.amount || 0), 0))}
                  </div>
                </div>
              )}

              {loadingExisting && (
                <div className="mb-4 p-3 bg-gray-800 rounded-lg">
                  <div className="text-sm text-gray-400 flex items-center gap-1.5">
                    <ArrowPathIcon className="w-4 h-4 animate-spin" />
                    Cargando ventas existentes...
                  </div>
                </div>
              )}

              {/* Resumen por método de pago */}
              {sales.length > 0 && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {Object.entries(salesByPaymentMethod()).map(([method, data]) => (
                    <div key={method} className="bg-gray-700 p-2 rounded">
                      <div className="font-medium text-gray-300">
                        {paymentMethods[method]}
                      </div>
                      <div className="text-green-400">
                        {data.count} venta{data.count !== 1 ? 's' : ''} • {formatSalesAmount(data.total)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Lista scrolleable de ventas */}
            <div className="flex-1 min-h-0 overflow-y-auto p-6">


              {/* Mostrar ventas existentes */}
              {existingSales && existingSales.length > 0 ? (
                <div className="mb-6">
                  <h4 className="text-sm font-medium text-gray-300 mb-3 flex items-center gap-1.5">
                    <CheckCircleIcon className="w-4 h-4" />
                    Ventas ya guardadas ({existingSales.length}):
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {existingSales.map((sale, index) => (
                      <div
                        key={`existing-${index}`}
                        className="p-2 border border-blue-600 rounded bg-blue-900/20 text-xs"
                      >
                        <div className="flex flex-col">
                          <span className="font-semibold text-blue-200 text-sm">
                            {formatSalesAmount(parseFloat(sale.amount || 0))}
                          </span>
                          <span className="text-blue-300 truncate">
                            {paymentMethods[sale.payment_method] || sale.payment_method || 'N/A'}
                            {sale.card_type && ` (${cardTypes[sale.card_type] || sale.card_type})`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Mostrar ventas nuevas agregadas */}
              {sales.length === 0 && existingSales.length === 0 ? (
                <div className="text-center text-gray-400 py-8">
                  <BanknotesIcon className="w-10 h-10 mx-auto mb-2 text-gray-500" />
                  <p>No hay ventas para esta fecha</p>
                  <p className="text-sm">Completa el formulario y presiona "Agregar"</p>
                </div>
              ) : sales.length > 0 ? (
                <div>
                  <h4 className="text-sm font-medium text-gray-300 mb-3 flex items-center gap-1.5">
                    <PlusIcon className="w-4 h-4" />
                    Ventas nuevas a guardar ({sales.length}):
                  </h4>
                  <div className="space-y-3">
                    {sales.map((sale) => (
                    <div
                      key={sale.id}
                      className="p-4 border border-gray-600 rounded-lg bg-green-900/20"
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs px-2 py-1 rounded bg-green-800 text-green-100">
                              {PAYMENT_METHOD_LABELS[sale.payment_method]}
                            </span>
                            <span className="text-xs text-gray-400">
                              {sale.date}
                            </span>
                          </div>
                          {sale.card_type && (
                            <div className="text-xs text-gray-300">
                              {cardTypes[sale.card_type]}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 ml-4">
                          <div className="text-lg font-bold text-green-400">
                            {formatSalesAmount(sale.amount)}
                          </div>
                          <button
                            onClick={() => handleEditSale(sale)}
                            className="text-blue-400 hover:text-blue-300 p-1"
                            title="Editar venta"
                            aria-label="Editar venta"
                          >
                            <PencilIcon className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleRemoveSale(sale.id)}
                            className="text-red-400 hover:text-red-300 p-1"
                            title="Eliminar venta"
                            aria-label="Eliminar venta"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Footer con botones - siempre visible */}
            <div className="flex-shrink-0 p-6 border-t border-gray-700 bg-gray-800">
              {saveResult && (
                <div
                  role="status"
                  className={`mb-3 p-3 rounded-lg flex items-center gap-2 text-sm ${
                    saveResult.error
                      ? 'bg-red-900/50 border border-red-500 text-red-200'
                      : 'bg-green-900/20 border border-green-800 text-green-400'
                  }`}
                >
                  {saveResult.error ? (
                    <ExclamationTriangleIcon className="w-5 h-5 flex-shrink-0" />
                  ) : (
                    <CheckCircleIcon className="w-5 h-5 flex-shrink-0" />
                  )}
                  {saveResult.error || `${saveResult.count} venta${saveResult.count !== 1 ? 's' : ''} guardada${saveResult.count !== 1 ? 's' : ''} correctamente`}
                </div>
              )}
              <div className="flex gap-3">
                <Button
                  onClick={onClose}
                  variant="outline"
                  className="flex-1"
                  disabled={loading}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={handleSaveBulk}
                  disabled={loading || sales.length === 0}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {loading ? 'Guardando...' : `Guardar ${sales.length} Venta${sales.length !== 1 ? 's' : ''}`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkSalesForm;
