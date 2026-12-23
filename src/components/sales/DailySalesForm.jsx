import React, { useState, useEffect } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { FormField, SelectField } from '../ui/FormFields';
import { getCurrentDateString } from '../../utils/dateTime';
import { formatSalesAmount } from './salesFormatting';

export default function DailySalesForm({
  sale,
  onSave,
  onClose,
  paymentMethods,
  cardTypes,
  initialDate
}) {
  const [formData, setFormData] = useState({
    date: '',
    amount: '',
    payment_method: 'efectivo',
    card_type: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (sale) {
      setFormData({
        date: sale.date,
        amount: sale.amount.toString(),
        payment_method: sale.payment_method,
        card_type: sale.card_type || ''
      });
    } else {
      // Para nueva venta, usar la fecha precargada (ej. desde el aviso de
      // efectivo faltante) o la de hoy por default
      setFormData({
        date: initialDate || getCurrentDateString(),
        amount: '',
        payment_method: 'efectivo',
        card_type: ''
      });
    }
  }, [sale, initialDate]);

  // Manejar tecla Escape para cerrar el modal
  useEffect(() => {
    const handleEscapeKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscapeKey);
    return () => document.removeEventListener('keydown', handleEscapeKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Validaciones
    if (!formData.date) {
      setError('La fecha es requerida');
      setLoading(false);
      return;
    }

    if (!formData.amount || isNaN(parseFloat(formData.amount)) || parseFloat(formData.amount) <= 0) {
      setError('El monto debe ser un número válido mayor a 0');
      setLoading(false);
      return;
    }

    if (!formData.payment_method) {
      setError('El método de pago es requerido');
      setLoading(false);
      return;
    }

    try {
      const saleData = {
        date: formData.date,
        amount: parseFloat(formData.amount),
        payment_method: formData.payment_method
      };

      // Solo incluir card_type si tiene valor
      if (formData.card_type) {
        saleData.card_type = formData.card_type;
      }

      const result = await onSave(saleData);

      if (result.success) {
        onClose();
      } else {
        setError(result.error || 'Error al guardar la venta');
      }
    } catch (err) {
      setError('Error inesperado al guardar la venta');
      console.error('Error saving sale:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => {
      const newData = {
        ...prev,
        [field]: value
      };

      // Si cambia el método de pago, limpiar card_type si no es aplicable
      if (field === 'payment_method') {
        if (value === 'efectivo' || value === 'otros') {
          newData.card_type = '';
        }
      }

      return newData;
    });

    // Limpiar error cuando el usuario empieza a escribir
    if (error) {
      setError('');
    }
  };

  // Determinar si mostrar el campo de tipo de tarjeta
  const showCardTypeField = () => {
    return ['debito', 'credito', 'transferencia', 'qr_digital'].includes(formData.payment_method);
  };

  const formatCurrencyInput = (value) => {
    // Remover caracteres no numéricos excepto punto y coma
    const cleaned = value.replace(/[^\d.,]/g, '');
    // Reemplazar coma por punto para decimales
    return cleaned.replace(',', '.');
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-gray-800 rounded-lg max-w-md w-full p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold text-white">
            {sale ? 'Editar Venta' : 'Nueva Venta'}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-300"
            disabled={loading}
            aria-label="Cerrar"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <ErrorMessage message={error} className="mb-4" />

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Fecha */}
          <FormField
            label="Fecha"
            id="sale-date"
            type="date"
            required
            value={formData.date}
            onChange={(e) => handleChange('date', e.target.value)}
            disabled={loading}
          />

          {/* Monto */}
          <FormField
            label="Monto"
            id="sale-amount"
            type="text"
            required
            value={formData.amount}
            onChange={(e) => handleChange('amount', formatCurrencyInput(e.target.value))}
            placeholder="0.00"
            disabled={loading}
            helpText="Use punto (.) para decimales. Ej: 1500.50"
          />

          {/* Método de Pago */}
          <SelectField
            label="Método de Pago"
            id="sale-payment-method"
            required
            value={formData.payment_method}
            onChange={(e) => handleChange('payment_method', e.target.value)}
            options={Object.entries(paymentMethods).map(([key, label]) => ({ value: key, label }))}
            disabled={loading}
          />

          {/* Tipo de Tarjeta/Servicio */}
          {showCardTypeField() && (
            <div>
              <SelectField
                label="Tipo de Tarjeta/Servicio"
                id="sale-card-type"
                value={formData.card_type}
                onChange={(e) => handleChange('card_type', e.target.value)}
                options={cardTypes ? Object.entries(cardTypes).map(([key, label]) => ({ value: key, label })) : []}
                placeholder="Seleccionar tipo"
                disabled={loading}
              />
              <div className="mt-1 text-xs text-gray-400">
                Opcional: especifica qué tarjeta o servicio se utilizó
              </div>
            </div>
          )}

          {/* Botones */}
          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              onClick={onClose}
              variant="outline"
              disabled={loading}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Guardando...
                </div>
              ) : (
                sale ? 'Actualizar' : 'Guardar'
              )}
            </Button>
          </div>
        </form>

        {/* Preview del monto */}
        {formData.amount && !isNaN(parseFloat(formData.amount)) && (
          <div className="mt-4 p-3 bg-blue-900 rounded-lg">
            <div className="text-sm text-blue-200">
              <strong>Vista previa:</strong> {formatSalesAmount(parseFloat(formData.amount))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
