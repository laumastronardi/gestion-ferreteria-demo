import React, { useState, useEffect } from 'react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Layout';
import { FormField, SelectField } from '../ui/FormFields';
import { INCOME_CATEGORIES, FIXED_EXPENSE_CATEGORIES, CARD_TYPES } from '../../services/dailyTransactionsApi';
import { useDateInput } from '../../hooks/useDateManagement';

// "Método de pago" no tiene columna propia en daily_transactions: efectivo se
// guarda sin card_type/card_method, débito/crédito se guardan en card_method
// (ver handleSubmit) — antes este campo se descartaba en silencio al guardar.
const PAYMENT_METHOD_OPTIONS = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'debito', label: 'Débito' },
  { value: 'credito', label: 'Crédito' },
];

const currentPeriod = () => new Date().toISOString().slice(0, 7);
const periodFromDate = (dateStr) => (dateStr ? dateStr.slice(0, 7) : currentPeriod());

const emptyForm = (fixedType) => ({
  type: fixedType || 'income',
  date: '',
  period: currentPeriod(),
  description: '',
  amount: '',
  category: '',
  payment_method: 'efectivo',
  card_type: '',
  notes: '',
});

const DailyTransactionForm = ({
  initialData = null,
  onSubmit,
  onCancel,
  loading = false,
  fixedType = null,
}) => {
  const [formData, setFormData] = useState(() => emptyForm(fixedType));
  const [errors, setErrors] = useState({});

  const dateInput = useDateInput(formData.date, true);

  useEffect(() => {
    setFormData((prev) => ({ ...prev, date: dateInput.value }));
  }, [dateInput.value]);

  useEffect(() => {
    if (initialData) {
      const paymentMethod = initialData.card_method || (initialData.card_type ? 'debito' : 'efectivo');
      const hasValidPeriod = initialData.subcategory && /^\d{4}-\d{2}$/.test(initialData.subcategory);
      setFormData({
        type: fixedType || initialData.type || 'income',
        date: initialData.date || '',
        period: hasValidPeriod ? initialData.subcategory : periodFromDate(initialData.date),
        description: initialData.description || '',
        amount: initialData.amount?.toString() || '',
        category: initialData.category || '',
        payment_method: paymentMethod,
        card_type: initialData.card_type || '',
        notes: initialData.notes || '',
      });
      if (initialData.date) dateInput.setValue(initialData.date);
    } else {
      setFormData(emptyForm(fixedType));
      dateInput.reset();
    }
  }, [initialData, fixedType]);

  const handleChange = (name) => (e) => {
    const value = e.target.value;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'payment_method' && !['debito', 'credito'].includes(value) && { card_type: '' }),
    }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const handleDateChange = (e) => dateInput.setValue(e.target.value);

  const validateForm = () => {
    const newErrors = {};
    if (dateInput.hasError) newErrors.date = dateInput.error;
    if (formData.type === 'expense' && !formData.period) newErrors.period = 'El período es requerido';
    if (!formData.description.trim()) newErrors.description = 'La descripción es requerida';
    if (!formData.amount || isNaN(parseFloat(formData.amount)) || parseFloat(formData.amount) <= 0) {
      newErrors.amount = 'El monto debe ser un número mayor a 0';
    }
    if (!formData.category) newErrors.category = 'La categoría es requerida';
    if (['debito', 'credito'].includes(formData.payment_method) && !formData.card_type) {
      newErrors.card_type = 'El tipo de tarjeta es requerido';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    const isCard = ['debito', 'credito'].includes(formData.payment_method);
    const submitData = {
      type: formData.type,
      date: dateInput.value,
      subcategory: formData.type === 'expense' ? formData.period : null,
      description: formData.description,
      amount: parseFloat(formData.amount),
      category: formData.category,
      notes: formData.notes,
      card_method: isCard ? formData.payment_method : null,
      card_type: isCard ? formData.card_type : null,
    };

    try {
      await onSubmit(submitData);
      if (!initialData) {
        setFormData(emptyForm(fixedType));
        dateInput.reset();
        setErrors({});
      }
    } catch (error) {
      console.error('Error al enviar formulario:', error);
    }
  };

  const categories = formData.type === 'income' ? INCOME_CATEGORIES : FIXED_EXPENSE_CATEGORIES;
  const categoryOptions = Object.entries(categories).map(([value, label]) => ({ value, label }));
  const cardTypeOptions = Object.entries(CARD_TYPES).map(([value, label]) => ({ value, label }));
  const showCardType = ['debito', 'credito'].includes(formData.payment_method);

  return (
    <Card title={initialData ? 'Editar gasto' : 'Nuevo gasto'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {!fixedType && (
          <SelectField
            label="Tipo"
            id="type"
            required
            value={formData.type}
            onChange={handleChange('type')}
            options={[{ value: 'income', label: 'Ingreso' }, { value: 'expense', label: 'Gasto' }]}
          />
        )}

        <div className={`grid grid-cols-1 gap-4 ${formData.type === 'expense' ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {formData.type === 'expense' && (
            <FormField
              label="Período"
              id="period"
              type="month"
              required
              value={formData.period}
              onChange={handleChange('period')}
              helpText={errors.period || 'Mes al que corresponde el gasto (puede diferir de la fecha de pago)'}
            />
          )}
          <FormField
            label="Fecha de pago"
            id="date"
            type="date"
            required
            value={dateInput.value}
            onChange={handleDateChange}
            onBlur={dateInput.onBlur}
            helpText={dateInput.hasError ? dateInput.error : undefined}
          />
          <FormField
            label="Monto"
            id="amount"
            type="number"
            step="0.01"
            min="0"
            required
            value={formData.amount}
            onChange={handleChange('amount')}
            placeholder="0.00"
            helpText={errors.amount}
          />
        </div>

        <FormField
          label="Descripción"
          id="description"
          required
          value={formData.description}
          onChange={handleChange('description')}
          placeholder="Descripción del gasto"
          helpText={errors.description}
        />

        <SelectField
          label="Categoría"
          id="category"
          required
          value={formData.category}
          onChange={handleChange('category')}
          options={categoryOptions}
          placeholder="Seleccionar categoría"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SelectField
            label="Método de pago"
            id="payment_method"
            required
            value={formData.payment_method}
            onChange={handleChange('payment_method')}
            options={PAYMENT_METHOD_OPTIONS}
          />

          {showCardType && (
            <SelectField
              label="Tipo de tarjeta"
              id="card_type"
              required
              value={formData.card_type}
              onChange={handleChange('card_type')}
              options={cardTypeOptions}
              placeholder="Seleccionar tipo"
            />
          )}
        </div>

        {errors.card_type && <p className="text-red-400 text-sm -mt-2">{errors.card_type}</p>}

        <div>
          <label className="block font-semibold mb-1" htmlFor="notes">Notas</label>
          <textarea
            id="notes"
            value={formData.notes}
            onChange={handleChange('notes')}
            placeholder="Notas adicionales (opcional)"
            rows={3}
            className="w-full border p-2 rounded bg-gray-700 text-gray-100 resize-vertical focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          />
        </div>

        <div className="flex gap-4 pt-4">
          <Button type="submit" disabled={loading} className="flex-1">
            {loading ? 'Guardando...' : (initialData ? 'Actualizar' : 'Crear gasto')}
          </Button>
          <Button type="button" onClick={onCancel} variant="outline" className="flex-1">
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
};

export default DailyTransactionForm;
