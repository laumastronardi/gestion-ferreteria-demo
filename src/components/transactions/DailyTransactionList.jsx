import React, { useState, useEffect } from 'react';
import { PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { Card } from '../ui/Layout';
import { SelectField } from '../ui/FormFields';
import DateRangePicker from '../ui/DateRangePicker';
import SalesPagination from '../sales/SalesPagination';
import TableCell from '../ui/TableCell';
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES, CARD_TYPES, CARD_METHODS } from '../../services/dailyTransactionsApi';
import { formatDateDisplay } from '../../utils/dateTime';

const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50];

const DailyTransactionList = ({
  transactions = [],
  onEdit,
  onDelete,
  loading = false,
  filters = { startDate: '', endDate: '' },
  onFilterChange,
}) => {
  const [confirmingDeleteId, setConfirmingDeleteId] = useState(null);
  const [localFilter, setLocalFilter] = useState({ type: '', category: '' });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);

  const getCategoryLabel = (type, category) => {
    const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    return categories[category] || category;
  };

  const getCardLabel = (cardType, cardMethod) => {
    if (!cardType && !cardMethod) return '';
    const methodLabel = cardMethod ? (CARD_METHODS[cardMethod] || cardMethod) : '';
    const typeLabel = cardType ? (CARD_TYPES[cardType] || cardType) : '';
    return [methodLabel, typeLabel].filter(Boolean).join(' ');
  };

  const filteredTransactions = transactions.filter((t) => {
    if (localFilter.type && t.type !== localFilter.type) return false;
    if (localFilter.category && t.category !== localFilter.category) return false;
    return true;
  });

  // Reset de página cuando cambian los filtros (rango de fechas, tipo, categoría) o el tamaño de página
  useEffect(() => {
    setCurrentPage(1);
  }, [filters.startDate, filters.endDate, localFilter.type, localFilter.category, itemsPerPage]);

  const totalItems = filteredTransactions.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedTransactions = filteredTransactions.slice(startIndex, startIndex + itemsPerPage);

  const handleLocalFilterChange = (name) => (e) => setLocalFilter((prev) => ({ ...prev, [name]: e.target.value }));
  const clearFilters = () => {
    setLocalFilter({ type: '', category: '' });
    onFilterChange && onFilterChange({ startDate: '', endDate: '' });
  };

  const totals = filteredTransactions.reduce((acc, t) => {
    const amount = parseFloat(t.amount) || 0;
    if (t.type === 'income') acc.income += amount;
    else acc.expenses += amount;
    return acc;
  }, { income: 0, expenses: 0 });
  totals.net = totals.income - totals.expenses;

  const categoryFilterOptions = Object.entries({ ...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES })
    .map(([value, label]) => ({ value, label }));

  if (loading) {
    return (
      <Card className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-4 bg-gray-700 rounded w-1/4" />
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => <div key={i} className="h-16 bg-gray-700 rounded" />)}
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block font-semibold mb-1">Rango de fechas</label>
            <DateRangePicker
              startDate={filters.startDate}
              endDate={filters.endDate}
              onDateChange={(range) => onFilterChange && onFilterChange(range)}
              className="w-full"
            />
          </div>
          <SelectField
            label="Tipo" id="filter-type" value={localFilter.type} onChange={handleLocalFilterChange('type')}
            options={[{ value: 'income', label: 'Ingresos' }, { value: 'expense', label: 'Gastos' }]}
            placeholder="Todos"
          />
          <SelectField
            label="Categoría" id="filter-category" value={localFilter.category} onChange={handleLocalFilterChange('category')}
            options={categoryFilterOptions}
            placeholder="Todas"
          />
        </div>
        <div className="flex justify-between items-center">
          <Button variant="outline" size="sm" onClick={clearFilters}>Limpiar filtros</Button>
          <div className="text-sm text-gray-400">{totalItems} transacciones</div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 text-center">
          <div className="text-sm text-gray-400">Total ingresos</div>
          <div className="text-lg font-semibold text-emerald-400 mt-1">{formatCurrency(totals.income)}</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-sm text-gray-400">Total gastos</div>
          <div className="text-lg font-semibold text-red-400 mt-1">{formatCurrency(totals.expenses)}</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-sm text-gray-400">Resultado neto</div>
          <div className={`text-lg font-semibold mt-1 ${totals.net >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {formatCurrency(totals.net)}
          </div>
        </Card>
      </div>

      <Card title="Gastos cargados">
        {filteredTransactions.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-gray-300 text-lg mb-2">No hay gastos cargados</div>
            <div className="text-gray-500">
              {transactions.length === 0 ? 'Agregá el primer gasto para comenzar' : 'No se encontraron gastos con los filtros aplicados'}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-end">
              <select
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="text-sm border border-gray-600 rounded px-2 py-1 bg-gray-700 text-white"
              >
                {ITEMS_PER_PAGE_OPTIONS.map((n) => (
                  <option key={n} value={n}>{n} por página</option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-700">
                <thead>
                  <tr>
                    <th className="px-2 py-1.5 text-left text-xs font-medium text-gray-400 uppercase">Fecha</th>
                    <th className="px-2 py-1.5 text-left text-xs font-medium text-gray-400 uppercase">Tipo</th>
                    <th className="px-2 py-1.5 text-left text-xs font-medium text-gray-400 uppercase">Categoría</th>
                    <th className="px-2 py-1.5 text-left text-xs font-medium text-gray-400 uppercase">Descripción</th>
                    <th className="px-2 py-1.5 text-right text-xs font-medium text-gray-400 uppercase">Monto</th>
                    <th className="px-2 py-1.5 text-right text-xs font-medium text-gray-400 uppercase">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {paginatedTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-gray-800/60">
                      <TableCell variant="dark">{formatDateDisplay(t.date, { day: '2-digit', month: '2-digit', year: 'numeric' })}</TableCell>
                      <TableCell>
                        <span className={t.type === 'income' ? 'text-emerald-400' : 'text-red-400'}>
                          {t.type === 'income' ? 'Ingreso' : 'Gasto'}
                        </span>
                      </TableCell>
                      <TableCell variant="dark">{getCategoryLabel(t.type, t.category)}</TableCell>
                      <TableCell className="max-w-[220px] truncate" title={t.description || ''}>
                        {t.description || '—'}
                        {(t.card_type || t.card_method) && (
                          <span className="text-gray-500"> · {getCardLabel(t.card_type, t.card_method)}</span>
                        )}
                      </TableCell>
                      <TableCell variant={t.type === 'income' ? 'success' : 'danger'} bold align="right">
                        {formatCurrency(t.amount)}
                      </TableCell>
                      <TableCell align="right">
                        {confirmingDeleteId === t.id ? (
                          <div className="flex justify-end items-center gap-1.5">
                            <span className="text-xs text-gray-400">¿Confirmás?</span>
                            <Button size="sm" variant="outline" onClick={() => setConfirmingDeleteId(null)}>
                              Cancelar
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => { onDelete && onDelete(t.id); setConfirmingDeleteId(null); }}>
                              Sí, eliminar
                            </Button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              aria-label="Editar gasto"
                              title="Editar"
                              onClick={() => onEdit && onEdit(t)}
                              className="p-1.5 rounded text-blue-400 hover:text-blue-300 hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                            >
                              <PencilIcon className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="Eliminar gasto"
                              title="Eliminar"
                              onClick={() => setConfirmingDeleteId(t.id)}
                              className="p-1.5 rounded text-red-400 hover:text-red-300 hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </TableCell>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <SalesPagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
          </div>
        )}
      </Card>
    </div>
  );
};

export default DailyTransactionList;
