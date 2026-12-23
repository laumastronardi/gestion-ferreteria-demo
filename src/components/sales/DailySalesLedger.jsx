import React, { useState, useMemo, useEffect } from 'react';
import {
  ChevronUpDownIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PencilIcon,
  TrashIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Layout';
import { Button } from '../ui/Button';
import TableCell from '../ui/TableCell';
import DateRangePicker from '../ui/DateRangePicker';
import { isCashPayment, CARD_TYPE_LABELS } from '../../services/dailySalesApi';
import { normalizeDateToISO, formatDateDisplay, compareDate } from '../../utils/dateTime';
import { formatSalesAmount } from './salesFormatting';
import SalesPagination from './SalesPagination';

const COLUMN_COUNT = 5;

export default function DailySalesLedger({
  sales,
  loading,
  filters,
  onFilterChange,
  onEdit,
  onDelete,
  onAddForDate,
  paymentMethodLabels
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [sortBy, setSortBy] = useState({ field: 'date', direction: 'desc' });
  const [expandedDate, setExpandedDate] = useState(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState(null);

  // Agrupa las ventas individuales por día — efectivo (carga manual) vs.
  // no-efectivo (Clover, granular) — sin una segunda consulta: `sales` ya
  // trae todo lo necesario.
  const dayGroups = useMemo(() => {
    const map = new Map();

    for (const sale of sales) {
      const key = sale.date;
      if (!map.has(key)) {
        map.set(key, { date: key, cash: 0, nonCash: 0, nonCashCount: 0, sales: [] });
      }
      const group = map.get(key);
      const amount = parseFloat(sale.amount) || 0;

      if (isCashPayment(sale.payment_method)) {
        group.cash += amount;
      } else {
        group.nonCash += amount;
        group.nonCashCount += 1;
      }
      group.sales.push(sale);
    }

    return Array.from(map.values()).map(group => ({
      ...group,
      total: group.cash + group.nonCash,
      missingCash: group.nonCashCount > 0 && group.cash === 0
    }));
  }, [sales]);

  const sortedDayGroups = useMemo(() => {
    const direction = sortBy.direction === 'asc' ? 1 : -1;
    return [...dayGroups].sort((a, b) => {
      if (sortBy.field === 'date') {
        return direction * compareDate(a.date, b.date);
      }
      return direction * (a[sortBy.field] - b[sortBy.field]);
    });
  }, [dayGroups, sortBy]);

  const missingCashDays = useMemo(
    () => dayGroups.filter(group => group.missingCash).sort((a, b) => compareDate(b.date, a.date)),
    [dayGroups]
  );

  const periodTotals = useMemo(() => dayGroups.reduce((acc, group) => ({
    cash: acc.cash + group.cash,
    nonCash: acc.nonCash + group.nonCash,
    nonCashCount: acc.nonCashCount + group.nonCashCount,
    total: acc.total + group.total
  }), { cash: 0, nonCash: 0, nonCashCount: 0, total: 0 }), [dayGroups]);

  // Reset página cuando cambien los filtros o el orden
  useEffect(() => {
    setCurrentPage(1);
  }, [filters, sortBy]);

  const totalItems = sortedDayGroups.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedDayGroups = sortedDayGroups.slice(startIndex, startIndex + itemsPerPage);

  const handleSort = (field) => {
    setSortBy(prev => ({
      field,
      direction: prev.field === field && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const getSortIcon = (field) => {
    if (sortBy.field !== field) return <ChevronUpDownIcon className="w-4 h-4" />;
    return sortBy.direction === 'asc'
      ? <ChevronUpIcon className="w-4 h-4" />
      : <ChevronDownIcon className="w-4 h-4" />;
  };

  const toggleExpanded = (date) => {
    setExpandedDate(prev => (prev === date ? null : date));
    setConfirmingDeleteId(null);
  };

  /** Las filas que trae el sync son totales del día, no transacciones sueltas. */
  const isFromClover = (sale) => sale.source === 'clover';

  const getPaymentMethodBadge = (method) => {
    const colors = {
      efectivo: 'bg-green-900 text-green-200',
      debito: 'bg-blue-900 text-blue-200',
      credito: 'bg-purple-900 text-purple-200',
      transferencia: 'bg-orange-900 text-orange-200',
      qr_digital: 'bg-indigo-900 text-indigo-200',
      prepaga: 'bg-teal-900 text-teal-200',
      otros: 'bg-gray-900 text-gray-200'
    };

    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors[method] || colors.otros}`}>
        {paymentMethodLabels[method] || method}
      </span>
    );
  };

  const getCardTypeBadge = (cardType) => {
    if (!cardType) {
      return <span className="text-xs text-gray-500">-</span>;
    }

    const colors = {
      visa: 'bg-blue-900 text-blue-200',
      mastercard: 'bg-orange-900 text-orange-200',
      billetera: 'bg-cyan-900 text-cyan-200',
      mercadopago: 'bg-cyan-900 text-cyan-200'
    };

    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors[cardType] || 'bg-gray-900 text-gray-200'}`}>
        {CARD_TYPE_LABELS[cardType] || cardType}
      </span>
    );
  };

  return (
    <Card className="p-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-white">
          Ventas por Día
        </h2>
        <div className="flex items-center gap-4">
          <div className="text-sm text-gray-400">
            {totalItems} días | Página {currentPage} de {Math.max(totalPages, 1)}
          </div>
          <select
            value={itemsPerPage}
            onChange={(e) => {
              setItemsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="text-sm border border-gray-600 rounded px-2 py-1 bg-gray-700 text-white"
          >
            <option value={5}>5 por página</option>
            <option value={10}>10 por página</option>
            <option value={25}>25 por página</option>
            <option value={50}>50 por página</option>
          </select>
        </div>
      </div>

      {/* Filtro de rango de fechas */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-300 mb-1">
          Rango de Fechas
        </label>
        <DateRangePicker
          startDate={filters.startDate}
          endDate={filters.endDate}
          onDateChange={({ startDate, endDate }) => {
            const normalizedStartDate = startDate ? (normalizeDateToISO(startDate) || startDate) : '';
            const normalizedEndDate = endDate ? (normalizeDateToISO(endDate) || endDate) : '';
            onFilterChange({
              ...filters,
              startDate: normalizedStartDate,
              endDate: normalizedEndDate
            });
          }}
          className="w-full"
        />
      </div>

      {(filters.startDate || filters.endDate) && (
        <div className="mb-4">
          <Button
            onClick={() => onFilterChange({ ...filters, startDate: '', endDate: '' })}
            variant="outline"
            size="sm"
            className="inline-flex items-center gap-1"
          >
            <TrashIcon className="w-4 h-4" />
            Limpiar Filtros
          </Button>
        </div>
      )}

      {/* Aviso agrupado de días con efectivo sin cargar */}
      {missingCashDays.length > 0 && (
        <div className="mb-4 bg-orange-900/50 border border-orange-500 text-orange-200 px-4 py-3 rounded">
          <div className="flex items-center gap-2 font-medium mb-2">
            <ExclamationTriangleIcon className="w-5 h-5 flex-shrink-0" />
            {missingCashDays.length === 1
              ? 'Falta cargar el efectivo de 1 día'
              : `Falta cargar el efectivo de ${missingCashDays.length} días`}
          </div>
          <div className="flex flex-wrap gap-2">
            {missingCashDays.map(day => (
              <Button
                key={day.date}
                onClick={() => onAddForDate(day.date)}
                variant="outline"
                size="sm"
                className="border-orange-400 text-orange-200 hover:bg-orange-900"
              >
                {formatDateDisplay(day.date, { day: '2-digit', month: '2-digit', year: 'numeric' })}
              </Button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      ) : dayGroups.length > 0 ? (
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-700">
              <thead className="bg-gray-800">
                <tr>
                  <th className="px-2 py-3 w-8" />
                  <th
                    className="px-6 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-700 transition-colors"
                    onClick={() => handleSort('date')}
                    title="Click para ordenar por fecha"
                  >
                    <div className="flex items-center gap-1">
                      Fecha {getSortIcon('date')}
                    </div>
                  </th>
                  <th
                    className="px-6 py-3 text-right text-xs font-medium text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-700 transition-colors"
                    onClick={() => handleSort('cash')}
                    title="Click para ordenar por efectivo"
                  >
                    <div className="flex items-center justify-end gap-1">
                      Efectivo {getSortIcon('cash')}
                    </div>
                  </th>
                  <th
                    className="px-6 py-3 text-right text-xs font-medium text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-700 transition-colors"
                    onClick={() => handleSort('nonCash')}
                    title="Click para ordenar por no efectivo"
                  >
                    <div className="flex items-center justify-end gap-1">
                      No Efectivo {getSortIcon('nonCash')}
                    </div>
                  </th>
                  <th
                    className="px-6 py-3 text-right text-xs font-medium text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-700 transition-colors"
                    onClick={() => handleSort('total')}
                    title="Click para ordenar por total"
                  >
                    <div className="flex items-center justify-end gap-1">
                      Total {getSortIcon('total')}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-gray-900 divide-y divide-gray-700">
                <tr className="border-b-2 border-gray-700 bg-gray-800/60">
                  <TableCell />
                  <TableCell variant="dark" bold>TOTAL PERÍODO</TableCell>
                  <TableCell variant="dark" bold align="right">
                    {formatSalesAmount(periodTotals.cash, { minimumFractionDigits: 0 })}
                  </TableCell>
                  <TableCell variant="dark" bold align="right">
                    {formatSalesAmount(periodTotals.nonCash, { minimumFractionDigits: 0 })}
                    <span className="text-gray-400 font-normal"> ({periodTotals.nonCashCount})</span>
                  </TableCell>
                  <TableCell variant="primary" bold align="right">
                    {formatSalesAmount(periodTotals.total, { minimumFractionDigits: 0 })}
                  </TableCell>
                </tr>
                {paginatedDayGroups.map((day) => (
                  <React.Fragment key={day.date}>
                    <tr
                      className="hover:bg-gray-800 cursor-pointer"
                      onClick={() => toggleExpanded(day.date)}
                    >
                      <TableCell align="center">
                        <ChevronRightIcon
                          className={`w-4 h-4 text-gray-500 transition-transform ${expandedDate === day.date ? 'rotate-90' : ''}`}
                        />
                      </TableCell>
                      <TableCell variant="dark">
                        {formatDateDisplay(day.date, {
                          weekday: 'short',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric'
                        })}
                      </TableCell>
                      <TableCell variant={day.missingCash ? 'warning' : 'dark'} align="right">
                        {day.missingCash ? (
                          <span className="inline-flex items-center gap-1">
                            <ExclamationTriangleIcon className="w-4 h-4" />
                            Falta cargar
                          </span>
                        ) : (
                          formatSalesAmount(day.cash, { minimumFractionDigits: 0 })
                        )}
                      </TableCell>
                      <TableCell variant="dark" align="right">
                        {formatSalesAmount(day.nonCash, { minimumFractionDigits: 0 })}
                        {day.nonCashCount > 0 && (
                          <span className="text-gray-400"> ({day.nonCashCount})</span>
                        )}
                      </TableCell>
                      <TableCell variant="primary" bold align="right">
                        {formatSalesAmount(day.total, { minimumFractionDigits: 0 })}
                      </TableCell>
                    </tr>
                    {expandedDate === day.date && (
                      <tr>
                        <td colSpan={COLUMN_COUNT} className="bg-gray-800/40 px-6 py-3">
                          <table className="min-w-full divide-y divide-gray-700">
                            <thead>
                              <tr>
                                <th className="px-4 py-2 text-right text-xs font-medium text-gray-400 uppercase">Monto</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-400 uppercase">Método de Pago</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-400 uppercase">Tipo de Tarjeta</th>
                                <th className="px-4 py-2 text-right text-xs font-medium text-gray-400 uppercase">Acciones</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700">
                              {day.sales.map((sale) => (
                                <tr key={sale.id}>
                                  <TableCell variant="dark" bold align="right">
                                    {formatSalesAmount(sale.amount)}
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex items-center gap-2">
                                      {getPaymentMethodBadge(sale.payment_method)}
                                      {isFromClover(sale) && (
                                        <span
                                          className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-900 text-emerald-200"
                                          title="Total importado automáticamente desde la terminal Clover"
                                        >
                                          Clover
                                        </span>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    {getCardTypeBadge(sale.card_type)}
                                  </TableCell>
                                  <TableCell align="right">
                                    {isFromClover(sale) ? (
                                      <span className="text-xs text-gray-500">Sincronizado</span>
                                    ) : confirmingDeleteId === sale.id ? (
                                      <div className="flex justify-end items-center gap-2">
                                        <span className="text-xs text-gray-400">¿Confirmás?</span>
                                        <Button
                                          onClick={() => setConfirmingDeleteId(null)}
                                          variant="outline"
                                          size="sm"
                                        >
                                          Cancelar
                                        </Button>
                                        <Button
                                          onClick={() => {
                                            onDelete(sale.id);
                                            setConfirmingDeleteId(null);
                                          }}
                                          variant="danger"
                                          size="sm"
                                        >
                                          Sí, eliminar
                                        </Button>
                                      </div>
                                    ) : (
                                      <div className="flex justify-end gap-2">
                                        <Button
                                          onClick={() => onEdit(sale)}
                                          variant="outline"
                                          size="sm"
                                          className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                                        >
                                          <PencilIcon className="w-4 h-4" />
                                          Editar
                                        </Button>
                                        <Button
                                          onClick={() => setConfirmingDeleteId(sale.id)}
                                          variant="outline"
                                          size="sm"
                                          className="inline-flex items-center gap-1 text-red-400 hover:text-red-300"
                                        >
                                          <TrashIcon className="w-4 h-4" />
                                          Eliminar
                                        </Button>
                                      </div>
                                    )}
                                  </TableCell>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          <SalesPagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      ) : (
        <div className="text-center py-8 text-gray-400">
          No hay datos para el período seleccionado
        </div>
      )}
    </Card>
  );
}
