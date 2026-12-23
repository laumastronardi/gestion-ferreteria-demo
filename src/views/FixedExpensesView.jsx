import React, { useEffect, useState, useCallback } from 'react';
import { useDailyTransactions } from '../hooks/useDailyTransactions';
import DailyTransactionForm from '../components/transactions/DailyTransactionForm';
import DailyTransactionList from '../components/transactions/DailyTransactionList';
import FixedExpenseQuickEntry from '../components/transactions/FixedExpenseQuickEntry';
import FixedExpenseTemplateManager from '../components/transactions/FixedExpenseTemplateManager';
import { Button } from '../components/ui/Button';
import { ErrorMessage } from '../components/ui/Layout';
import { getFirstDayOfMonth, getLastDayOfMonth } from '../utils/dateTime';

const TABS = [
  { id: 'quick', label: 'Carga rápida' },
  { id: 'history', label: 'Historial completo' },
  { id: 'manage', label: 'Administrar ítems' },
];

export default function FixedExpensesView() {
  const [activeTab, setActiveTab] = useState('quick');
  const [showForm, setShowForm] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [filters, setFilters] = useState(() => ({
    startDate: getFirstDayOfMonth(),
    endDate: getLastDayOfMonth(),
  }));

  const {
    transactions,
    loading,
    error,
    loadTransactions,
    addTransaction,
    editTransaction,
    removeTransaction,
  } = useDailyTransactions();

  const refresh = useCallback(() => {
    loadTransactions(filters.startDate || null, filters.endDate || null);
  }, [filters.startDate, filters.endDate]);

  useEffect(() => {
    if (activeTab === 'history') refresh();
  }, [activeTab, refresh]);

  const expenseTransactions = transactions.filter((t) => t.type === 'expense');

  const handleSubmit = async (formData) => {
    const result = editingTransaction
      ? await editTransaction(editingTransaction.id, formData)
      : await addTransaction(formData);
    if (result.success) {
      setShowForm(false);
      setEditingTransaction(null);
      refresh();
    }
  };

  const handleEdit = (transaction) => {
    setEditingTransaction(transaction);
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingTransaction(null);
  };

  const handleDelete = async (id) => {
    await removeTransaction(id);
    refresh();
  };

  const handleFilterChange = ({ startDate, endDate }) => {
    setFilters({ startDate: startDate || '', endDate: endDate || '' });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-white">Gastos Fijos</h1>
        {activeTab === 'history' && (
          showForm ? (
            <Button variant="outline" onClick={handleCancel}>
              ← Volver a gastos
            </Button>
          ) : (
            <Button onClick={() => { setEditingTransaction(null); setShowForm(true); }}>
              + Nuevo gasto
            </Button>
          )
        )}
      </div>

      <div className="flex gap-1 border-b border-gray-700">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              activeTab === tab.id
                ? 'border-brand-500 text-white'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <ErrorMessage message={error} />}

      {activeTab === 'quick' ? (
        <FixedExpenseQuickEntry onManageItems={() => setActiveTab('manage')} />
      ) : activeTab === 'manage' ? (
        <FixedExpenseTemplateManager />
      ) : (
        <>
          {showForm && (
            <DailyTransactionForm
              initialData={editingTransaction}
              fixedType="expense"
              onSubmit={handleSubmit}
              onCancel={handleCancel}
              loading={loading}
            />
          )}

          <DailyTransactionList
            transactions={expenseTransactions}
            onEdit={handleEdit}
            onDelete={handleDelete}
            loading={loading && !showForm}
            filters={filters}
            onFilterChange={handleFilterChange}
          />
        </>
      )}
    </div>
  );
}
