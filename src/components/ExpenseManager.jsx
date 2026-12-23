import React, { useState } from 'react';
import { Button } from './ui/Button';
import { FormField } from './ui/FormFields';
import { formatCurrency } from '../utils/salary';

export function ExpenseManager({ expenses, onAddExpense, onRemoveExpense }) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');

  const handleAddExpense = () => {
    if (description.trim() && amount && !isNaN(amount)) {
      onAddExpense({
        description: description.trim(),
        amount: parseFloat(amount)
      });
      setDescription('');
      setAmount('');
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleAddExpense();
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="font-semibold">Extras</h3>
      
      {/* Formulario para agregar gasto */}
      <div className="flex gap-2">
        <FormField
          label=""
          id="expense-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Descripción del extra"
          onKeyPress={handleKeyPress}
          className="flex-1"
        />
        <FormField
          label=""
          id="expense-amount"
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Monto"
          onKeyPress={handleKeyPress}
          className="w-32"
        />
        <Button
          variant="secondary"
          onClick={handleAddExpense}
          disabled={!description.trim() || !amount}
          className="self-end"
        >
          Agregar
        </Button>
      </div>

      {/* Lista de gastos */}
      {expenses.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {expenses.map((expense, index) => (
              <ExpenseTag
                key={index}
                expense={expense}
                onRemove={() => onRemoveExpense(index)}
              />
            ))}
          </div>
          <div className="text-sm text-gray-300">
            Total extras: {formatCurrency(expenses.reduce((sum, e) => sum + e.amount, 0))}
          </div>
        </div>
      )}
    </div>
  );
}

function ExpenseTag({ expense, onRemove }) {
  return (
    <div className="bg-gray-700 p-2 rounded flex items-center gap-2 text-sm">
      <span>
        {expense.description}: {formatCurrency(expense.amount)}
      </span>
      <button
        type="button"
        onClick={onRemove}
        className="text-red-400 hover:text-red-300 font-bold text-lg leading-none"
        title="Eliminar"
      >
        ×
      </button>
    </div>
  );
}
