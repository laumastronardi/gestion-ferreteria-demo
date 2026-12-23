import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui';
import DateRangePicker from '../ui/DateRangePicker';
import { getSupplierColor, getAlternatingSupplierColors } from '../../utils/supplierUtils';
import DueDateCell from './DueDateCell';
import { compareDate, formatDateDisplay, getCurrentDateString, formatDateToISO, addDays } from '../../utils/dateTime';
import { formatDateForInput } from '../../utils/invoiceUtils';
import { calculateInvoiceTotal, computeInvoiceTotals } from '../../utils/invoiceCalculations';
import { PAYMENT_STATUS_COLORS, PAYMENT_STATUS_LABELS, calculateInvoiceType } from '../../services/suppliers/types';
import { useSentryLogger } from '../../hooks/useSentryLogger';
import { exportSelectedInvoicesToBankTransfer } from '../../utils/bankTransferExport';

const SupplierInvoiceList = ({ 
  invoices, 
  suppliers, 
  loading, 
  filters, 
  onFilterChange, 
  onEdit, 
  onDelete, 
  onUpdatePaymentStatus,
  invoiceTypeLabels,
  onShowExcelImporter,
  onQuickInvoice,
  onNewInvoice
}) => {
  const navigate = useNavigate();
  const { logError, logUserAction, logDataError } = useSentryLogger();
  
  const [localFilters, setLocalFilters] = useState(filters || {});
  const [currentPage, setCurrentPage] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  // Cambio a array para soportar múltiples criterios de ordenamiento
  const [sortConfigs, setSortConfigs] = useState([{ key: 'invoice_date', direction: 'desc' }]);
  
  // Estados para selección múltiple
  const [selectedInvoices, setSelectedInvoices] = useState(new Set());
  
  // Estados para autocompletado de proveedor
  const [supplierSearchTerm, setSupplierSearchTerm] = useState('');
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [filteredSuppliersForFilter, setFilteredSuppliersForFilter] = useState([]);
  const [selectedSupplierIndex, setSelectedSupplierIndex] = useState(-1);

  // Estados para filtro de estados de pago
  const [selectedPaymentStatuses, setSelectedPaymentStatuses] = useState(new Set());
  const [showPaymentStatusDropdown, setShowPaymentStatusDropdown] = useState(false);

  // Estado para filtro de vencimiento
  const [showDueSoonFilter, setShowDueSoonFilter] = useState(false);

  // Estados para modal de fecha de pago
  const [showPaymentDateModal, setShowPaymentDateModal] = useState(false);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState(null);
  const [selectedPaymentDate, setSelectedPaymentDate] = useState('');
  
  // Estados para modal de fecha de pago en lotes
  const [showBulkPaymentDateModal, setShowBulkPaymentDateModal] = useState(false);
  const [bulkPaymentDate, setBulkPaymentDate] = useState('');

  useEffect(() => {
    setLocalFilters(filters || {});
  }, [filters]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(0);
  }, [localFilters]);

  // Filter and sort invoices with multiple criteria
  const sortedInvoices = React.useMemo(() => {
    // First apply payment status filter
    let filteredInvoices = invoices;
    
    if (selectedPaymentStatuses.size > 0) {
      filteredInvoices = invoices.filter(invoice => {
        const status = invoice.payment_status || 'A pagar';
        return selectedPaymentStatuses.has(status);
      });
    }

    // Apply due soon filter (próximas a vencer o vencidas, no pagadas)
    if (showDueSoonFilter) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const daysAhead = 7; // Mostrar facturas que vencen en los próximos 7 días
      const futureDate = new Date(today);
      futureDate.setDate(today.getDate() + daysAhead);
      
      filteredInvoices = filteredInvoices.filter(invoice => {
        // Solo facturas no pagadas
        const status = invoice.payment_status || 'A pagar';
        if (status === 'Pagado') return false;
        
        // Calcular fecha de vencimiento
        const invoiceDate = new Date(invoice.invoice_date);
        const paymentTermDays = invoice.suppliers?.payment_term_days || 0;
        const dueDate = new Date(invoiceDate);
        dueDate.setDate(invoiceDate.getDate() + paymentTermDays);
        dueDate.setHours(0, 0, 0, 0);
        
        // Mostrar si está vencida o vence en los próximos 7 días
        return dueDate <= futureDate;
      });
    }

    // Then sort the filtered invoices
    if (!sortConfigs.length) return filteredInvoices;

    try {
      return [...filteredInvoices].sort((a, b) => {
        // Evaluar cada criterio de ordenamiento en secuencia
        for (const sortConfig of sortConfigs) {
          let aValue = a[sortConfig.key];
          let bValue = b[sortConfig.key];

          // Handle special cases
          if (sortConfig.key === 'suppliers.name') {
            aValue = a.suppliers?.name || '';
            bValue = b.suppliers?.name || '';
          } else if (sortConfig.key === 'invoice_date' || sortConfig.key === 'payment_date') {
            aValue = a[sortConfig.key];
            bValue = b[sortConfig.key];
            const dateComparison = compareDate(aValue, bValue) * (sortConfig.direction === 'asc' ? 1 : -1);
            if (dateComparison !== 0) return dateComparison;
            continue;
          } else if (typeof aValue === 'string' && typeof bValue === 'string') {
            aValue = aValue.toLowerCase();
            bValue = bValue?.toLowerCase() || '';
          } else if (typeof aValue === 'number' || aValue instanceof Date) {
            // Numbers and dates can be compared directly
          } else {
            // Convert to string for comparison - asegurar que no sean null
            aValue = String(aValue || '').toLowerCase();
            bValue = String(bValue || '').toLowerCase();
          }

          let comparison = 0;
          if (aValue < bValue) {
            comparison = sortConfig.direction === 'asc' ? -1 : 1;
          } else if (aValue > bValue) {
            comparison = sortConfig.direction === 'asc' ? 1 : -1;
          }

          // Si hay diferencia en este criterio, retornar
          if (comparison !== 0) {
            return comparison;
          }
          // Si son iguales, continuar con el siguiente criterio
        }
        return 0; // Todos los criterios son iguales
      });
    } catch (error) {
      logError(error, {
        sortConfigs,
        invoicesCount: filteredInvoices.length,
        function: 'sortedInvoices'
      }, 'Error al ordenar las facturas');
      
      // Retornar invoices sin ordenar en caso de error
      return filteredInvoices;
    }
  }, [invoices, sortConfigs, selectedPaymentStatuses, showDueSoonFilter]);

  // Calculate alternating colors for all sorted invoices (maintains pattern across pages)
  const supplierColorMap = React.useMemo(() => {
    return getAlternatingSupplierColors(sortedInvoices);
  }, [sortedInvoices]);

  // Calculate pagination with sorted invoices
  const totalItems = sortedInvoices.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = currentPage * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  const currentInvoices = sortedInvoices.slice(startIndex, endIndex);

  const itemsPerPageOptions = [10, 25, 50, 100, 250, 500, 1000];

  const handleFilterChange = (key, value) => {
    const newFilters = { ...localFilters, [key]: value };
    setLocalFilters(newFilters);
    if (onFilterChange) {
      onFilterChange(newFilters);
    }
  };

  const handleClearAllFilters = () => {
    // Calcular fecha de hace 60 días para aplicar como filtro por defecto
    const today = new Date();
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(today.getDate() - 60);
    
    const newFilters = { 
      supplierId: null,
      invoiceType: null,
      month: null, 
      year: null,
      startDate: formatDateToISO(sixtyDaysAgo), // Aplicar filtro de últimos 60 días por defecto
      endDate: formatDateToISO(today)
    };
    setLocalFilters(newFilters);
    setShowDueSoonFilter(false); // Limpiar filtro de vencimiento
    if (onFilterChange) {
      onFilterChange(newFilters);
    }
  };

  const handlePageChange = (newPage) => {
    setCurrentPage(newPage);
  };

  const handleItemsPerPageChange = (newItemsPerPage) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(0); // Reset to first page when changing items per page
  };

  const goToFirstPage = () => setCurrentPage(0);
  const goToLastPage = () => setCurrentPage(totalPages - 1);
  const goToPreviousPage = () => setCurrentPage(Math.max(0, currentPage - 1));
  const goToNextPage = () => setCurrentPage(Math.min(totalPages - 1, currentPage + 1));

  // Componente de paginado reutilizable
  const PaginationControls = ({ className = "" }) => (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg ${className}`}>
      {/* Items per page selector */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-700 dark:text-gray-300">Mostrar</span>
        <select
          value={itemsPerPage}
          onChange={(e) => handleItemsPerPageChange(Number(e.target.value))}
          className="px-3 py-1 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
        >
          {itemsPerPageOptions.map(option => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <span className="text-sm text-gray-700 dark:text-gray-300">
          registros por página
        </span>
      </div>

      {/* Page info */}
      <div className="text-sm text-gray-700 dark:text-gray-300">
        Mostrando {startIndex + 1} a {endIndex} de {totalItems} facturas
      </div>

      {/* Pagination buttons */}
      <div className="flex flex-wrap items-center gap-1">
        <Button
          onClick={goToFirstPage}
          disabled={currentPage === 0}
          className="px-2 py-1 text-sm"
          title="Primera página"
        >
          ⏮
        </Button>
        <Button
          onClick={goToPreviousPage}
          disabled={currentPage === 0}
          className="px-2 py-1 text-sm"
          title="Página anterior"
        >
          ◀
        </Button>
        
        {/* Page numbers */}
        <div className="flex items-center gap-1 mx-2">
          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
            let pageNum;
            if (totalPages <= 5) {
              pageNum = i;
            } else if (currentPage < 2) {
              pageNum = i;
            } else if (currentPage > totalPages - 3) {
              pageNum = totalPages - 5 + i;
            } else {
              pageNum = currentPage - 2 + i;
            }
            
            return (
              <Button
                key={pageNum}
                onClick={() => handlePageChange(pageNum)}
                className={`px-3 py-1 text-sm ${
                  currentPage === pageNum 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300'
                }`}
              >
                {pageNum + 1}
              </Button>
            );
          })}
        </div>

        <Button
          onClick={goToNextPage}
          disabled={currentPage >= totalPages - 1}
          className="px-2 py-1 text-sm"
          title="Página siguiente"
        >
          ▶
        </Button>
        <Button
          onClick={goToLastPage}
          disabled={currentPage >= totalPages - 1}
          className="px-2 py-1 text-sm"
          title="Última página"
        >
          ⏭
        </Button>
      </div>
    </div>
  );

  const handleSort = (key, event) => {
    const isCtrlPressed = event?.ctrlKey || event?.metaKey; // Ctrl en Windows/Linux, Cmd en Mac
    
    // Log user action
    logUserAction('Ordenar tabla', {
      sortKey: key,
      ctrlPressed: isCtrlPressed,
      currentSortConfigs: sortConfigs
    });
    
    setSortConfigs(prevConfigs => {
      // Buscar si ya existe este criterio
      const existingIndex = prevConfigs.findIndex(config => config.key === key);
      
      if (isCtrlPressed) {
        // Ctrl+Click: Agregar/modificar criterio sin eliminar otros
        if (existingIndex >= 0) {
          // Ya existe, cambiar dirección
          const newConfigs = [...prevConfigs];
          newConfigs[existingIndex] = {
            ...newConfigs[existingIndex],
            direction: newConfigs[existingIndex].direction === 'asc' ? 'desc' : 'asc'
          };
          return newConfigs;
        } else {
          // No existe, agregar al final
          return [...prevConfigs, { key, direction: 'asc' }];
        }
      } else {
        // Click normal: Reemplazar todos los criterios
        if (existingIndex >= 0 && prevConfigs.length === 1) {
          // Es el único criterio, cambiar dirección
          return [{ key, direction: prevConfigs[0].direction === 'asc' ? 'desc' : 'asc' }];
        } else {
          // Nuevo criterio único
          return [{ key, direction: 'asc' }];
        }
      }
    });
    setCurrentPage(0); // Reset to first page when sorting
  };

  const getSortIcon = (columnKey) => {
    const sortIndex = sortConfigs.findIndex(config => config.key === columnKey);
    
    if (sortIndex === -1) {
      return '•'; // Punto simple para no ordenado
    }
    
    const config = sortConfigs[sortIndex];
    const arrow = config.direction === 'asc' ? '▲' : '▼';
    
    // Si hay múltiples criterios, mostrar el número de orden
    if (sortConfigs.length > 1) {
      return `${arrow}${sortIndex + 1}`;
    }
    
    return arrow;
  };

  const getColumnDisplayName = (key) => {
    const columnNames = {
      'invoice_date': 'Fecha',
      'suppliers.name': 'Proveedor',
      'invoice_number': 'Nro Factura',
      'invoice_type': 'Tipo',
      'net_amount': 'Monto neto',
      'iva_amount': 'IVA',
      'gross_income': 'Ing. Brutos',
      'other_charges': 'Otros Cargos',
      'discount': 'Descuento',
      'total_amount': 'Total',
      'payment_status': 'Estado',
      'payment_date': 'Fecha Pago'
    };
    return columnNames[key] || key;
  };

  // Funciones para el autocompletado de proveedor
  const handleSupplierSearchChange = (value) => {
    setSupplierSearchTerm(value);
    
    if (value.length > 0) {
      const filtered = suppliers.filter(supplier =>
        supplier.name.toLowerCase().includes(value.toLowerCase())
      );
      setFilteredSuppliersForFilter(filtered);
      setShowSupplierDropdown(true);
      setSelectedSupplierIndex(-1);
    } else {
      setShowSupplierDropdown(false);
      // Si se borra el texto, limpiar el filtro
      handleFilterChange('supplierId', '');
    }
  };

  const selectSupplierFromDropdown = (supplier) => {
    setSupplierSearchTerm(supplier.name);
    setShowSupplierDropdown(false);
    setSelectedSupplierIndex(-1);
    handleFilterChange('supplierId', supplier.id);
  };

  const handleSupplierKeyDown = (e) => {
    if (!showSupplierDropdown) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedSupplierIndex(prev => 
          prev < filteredSuppliersForFilter.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedSupplierIndex(prev => prev > 0 ? prev - 1 : -1);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedSupplierIndex >= 0) {
          selectSupplierFromDropdown(filteredSuppliersForFilter[selectedSupplierIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setShowSupplierDropdown(false);
        setSelectedSupplierIndex(-1);
        break;
    }
  };

  const handleSupplierBlur = () => {
    setTimeout(() => {
      setShowSupplierDropdown(false);
      
      // Si hay texto pero no coincide exactamente con un proveedor, buscar coincidencia exacta
      if (supplierSearchTerm && !localFilters.supplierId) {
        const exactMatch = suppliers.find(supplier => 
          supplier.name.toLowerCase().trim() === supplierSearchTerm.toLowerCase().trim()
        );
        
        if (exactMatch) {
          handleFilterChange('supplierId', exactMatch.id);
        } else {
          // Si no hay coincidencia exacta, limpiar el campo
          setSupplierSearchTerm('');
        }
      }
    }, 150);
  };

  // Sincronizar el campo de búsqueda con el filtro seleccionado
  useEffect(() => {
    if (localFilters.supplierId && suppliers) {
      const selectedSupplier = suppliers.find(s => s.id === parseInt(localFilters.supplierId));
      if (selectedSupplier) {
        setSupplierSearchTerm(selectedSupplier.name);
      }
    } else {
      setSupplierSearchTerm('');
    }
  }, [localFilters.supplierId, suppliers]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showPaymentStatusDropdown && !event.target.closest('.payment-status-filter')) {
        setShowPaymentStatusDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showPaymentStatusDropdown]);

  // Funciones para el filtro de estados de pago
  const handlePaymentStatusToggle = (status) => {
    const newSelectedStatuses = new Set(selectedPaymentStatuses);
    if (newSelectedStatuses.has(status)) {
      newSelectedStatuses.delete(status);
    } else {
      newSelectedStatuses.add(status);
    }
    setSelectedPaymentStatuses(newSelectedStatuses);
  };

  const clearPaymentStatusFilter = () => {
    setSelectedPaymentStatuses(new Set());
    setShowPaymentStatusDropdown(false);
  };

  const getSelectedPaymentStatusesText = () => {
    if (selectedPaymentStatuses.size === 0) return 'Todos los estados';
    if (selectedPaymentStatuses.size === Object.keys(PAYMENT_STATUS_LABELS).length) return 'Todos los estados';
    
    const statusArray = Array.from(selectedPaymentStatuses);
    if (statusArray.length === 1) {
      return PAYMENT_STATUS_LABELS[statusArray[0]];
    }
    return `${statusArray.length} estados seleccionados`;
  };

  const formatAmount = (amount) => {
    return `$${amount.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Helper para formatear descuento con porcentaje y monto
  const formatDiscount = (invoice) => {
    const { discountPct, discountAmount } = computeInvoiceTotals(invoice);
    if (discountPct <= 0) return '-';

    return (
      <div className="text-xs">
        <div className="text-red-600 dark:text-red-400 font-medium">
          {discountPct.toFixed(1)}%
        </div>
        <div className="text-gray-500 dark:text-gray-400">
          {formatAmount(discountAmount)}
        </div>
      </div>
    );
  };

  const getTypeColor = (type) => {
    switch (type) {
      case 'invoice': return 'bg-emerald-200 text-emerald-800 dark:bg-emerald-800/50 dark:text-emerald-200';
      case 'credit_note': return 'bg-rose-200 text-rose-800 dark:bg-rose-800/50 dark:text-rose-200';
      default: return 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-200';
    }
  };

  const getInvoiceType = (invoice) => {
    // Usar el tipo de factura que viene de la base de datos
    if (invoice.invoice_type) {
      return invoice.invoice_type;
    }
    
    // Fallback: calcular basándose en montos (para facturas viejas sin tipo)
    return calculateInvoiceType(parseFloat(invoice.net_amount || 0));
  };

  const getTypeLabel = (type) => {
    return invoiceTypeLabels?.[type] || type;
  };

  // Funciones para cambio rápido de estado de pago
  const handleQuickStatusChange = async (invoice, newStatus) => {
    if (!onUpdatePaymentStatus) return;

    // Si el estado es "Pagado", abrir modal para seleccionar fecha
    if (newStatus === 'Pagado') {
      setSelectedInvoiceForPayment(invoice);
      setSelectedPaymentDate(formatDateForInput(invoice.payment_date) || new Date().toISOString().split('T')[0]);
      setShowPaymentDateModal(true);
      return;
    }

    // Para otros estados, procesar directamente
    await processStatusChange(invoice, newStatus, null);
  };

  const processStatusChange = async (invoice, newStatus, paymentDate) => {
    try {
      // Log user action
      logUserAction('Cambio rápido de estado de pago', {
        invoiceId: invoice.id,
        oldStatus: invoice.payment_status,
        newStatus: newStatus,
        supplier: invoice.suppliers?.name,
        paymentDate: paymentDate
      });

      const updateData = {
        ...invoice,
        payment_status: newStatus,
        payment_date: newStatus === 'Pagado' ? paymentDate : null
      };

      await onUpdatePaymentStatus(invoice.id, updateData);
    } catch (error) {
      logError(error, {
        invoiceId: invoice.id,
        newStatus: newStatus,
        operation: 'quick_status_change'
      }, 'Error al actualizar estado de pago');
      console.error('Error al actualizar estado de pago:', error);
    }
  };

  const handlePaymentDateConfirm = async () => {
    if (!selectedInvoiceForPayment || !selectedPaymentDate) return;
    
    await processStatusChange(selectedInvoiceForPayment, 'Pagado', selectedPaymentDate);
    setShowPaymentDateModal(false);
    setSelectedInvoiceForPayment(null);
    setSelectedPaymentDate('');
  };

  // Componente para los botones de estado rápido
  const QuickStatusButtons = ({ invoice }) => {
    const currentStatus = invoice.payment_status || 'A pagar';
    
    const statusButtons = [
      { 
        status: 'A pagar', 
        label: '💳', 
        title: 'Marcar como A pagar',
        color: 'text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20'
      },
      { 
        status: 'preparado', 
        label: '⏳', 
        title: 'Marcar como Preparado',
        color: 'text-yellow-600 hover:bg-yellow-50 dark:hover:bg-yellow-900/20'
      },
      { 
        status: 'Pagado', 
        label: '✅', 
        title: 'Marcar como Pagado',
        color: 'text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20'
      }
    ];

    return (
      <div className="flex space-x-1">
        {statusButtons.map(({ status, label, title, color }) => (
          <button
            key={status}
            onClick={(e) => {
              e.stopPropagation(); // Evitar que se active el onClick de la fila
              handleQuickStatusChange(invoice, status);
            }}
            disabled={currentStatus === status}
            className={`
              p-1 rounded transition-colors text-sm
              ${currentStatus === status 
                ? 'bg-gray-200 dark:bg-gray-700 cursor-not-allowed opacity-50' 
                : `${color} hover:scale-110`
              }
            `}
            title={title}
          >
            {label}
          </button>
        ))}
      </div>
    );
  };

  // Funciones para selección múltiple
  const handleSelectAll = () => {
    if (selectedInvoices.size === currentInvoices.length) {
      setSelectedInvoices(new Set());
    } else {
      const allIds = new Set(currentInvoices.map(invoice => invoice.id));
      setSelectedInvoices(allIds);
    }
  };

  const handleSelectInvoice = (invoiceId) => {
    const newSelected = new Set(selectedInvoices);
    if (newSelected.has(invoiceId)) {
      newSelected.delete(invoiceId);
    } else {
      newSelected.add(invoiceId);
    }
    setSelectedInvoices(newSelected);
  };

  const getSelectedInvoicesData = () => {
    return currentInvoices.filter(invoice => selectedInvoices.has(invoice.id));
  };

  const calculateSelectedTotal = () => {
    return getSelectedInvoicesData().reduce((total, invoice) => {
      return total + calculateInvoiceTotal(invoice);
    }, 0);
  };

  const handleBulkMarkAsPaid = async () => {
    if (selectedInvoices.size === 0 || !onUpdatePaymentStatus) return;
    
    // Abrir modal para seleccionar fecha de pago en lotes
    setBulkPaymentDate(new Date().toISOString().split('T')[0]);
    setShowBulkPaymentDateModal(true);
  };

  const processBulkMarkAsPaid = async () => {
    if (selectedInvoices.size === 0 || !onUpdatePaymentStatus || !bulkPaymentDate) return;
    
    const selectedData = getSelectedInvoicesData();
    
    try {
      logUserAction('Marcado masivo como pagado', {
        invoiceCount: selectedData.length,
        paymentDate: bulkPaymentDate,
        invoiceIds: selectedData.map(inv => inv.id)
      });

      for (const invoice of selectedData) {
        if (invoice.payment_status !== 'Pagado') {
          const updateData = {
            ...invoice,
            payment_status: 'Pagado',
            payment_date: bulkPaymentDate
          };
          await onUpdatePaymentStatus(invoice.id, updateData);
        }
      }
      
      setSelectedInvoices(new Set()); // Limpiar selección después del éxito
      setShowBulkPaymentDateModal(false);
      setBulkPaymentDate('');
    } catch (error) {
      logError(error, {
        operation: 'bulk_mark_as_paid',
        invoiceCount: selectedData.length
      }, 'Error al marcar facturas como pagadas en lotes');
      console.error('Error al marcar facturas como pagadas:', error);
    }
  };

  const handleBulkMarkAsPrepared = async () => {
    if (selectedInvoices.size === 0 || !onUpdatePaymentStatus) return;
    
    const selectedData = getSelectedInvoicesData();
    
    try {
      for (const invoice of selectedData) {
        if (invoice.payment_status !== 'preparado') {
          const updateData = {
            ...invoice,
            payment_status: 'preparado',
            payment_date: null // Limpiar fecha de pago si estaba pagada
          };
          await onUpdatePaymentStatus(invoice.id, updateData);
        }
      }
      setSelectedInvoices(new Set()); // Limpiar selección después del éxito
    } catch (error) {
      console.error('Error al marcar facturas como preparadas:', error);
    }
  };

  const handleExportBankTransfer = async () => {
    if (selectedInvoices.size === 0) {
      console.warn('No hay facturas seleccionadas para exportar');
      return;
    }
    
    const selectedData = getSelectedInvoicesData();
    
    // Log user action
    logUserAction('Exportar transferencias bancarias', {
      invoicesCount: selectedData.length,
      totalAmount: calculateSelectedTotal()
    });
    
    try {
      await exportSelectedInvoicesToBankTransfer(selectedData);
    } catch (error) {
      console.error('Error al exportar transferencias bancarias:', error);
      alert('Error al generar el archivo de transferencias. Por favor, intenta nuevamente.');
    }
  };

  // Reset selected invoices when invoices change or filters change
  useEffect(() => {
    setSelectedInvoices(new Set());
  }, [invoices, localFilters]);

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/4 mb-4"></div>
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-16 bg-gray-200 dark:bg-gray-700 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-white dark:bg-gray-800 rounded-lg shadow">
      {/* Filters */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <div className="relative">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Proveedor
            </label>
            <input
              type="text"
              value={supplierSearchTerm}
              onChange={(e) => handleSupplierSearchChange(e.target.value)}
              onKeyDown={handleSupplierKeyDown}
              onBlur={handleSupplierBlur}
              onFocus={() => supplierSearchTerm && setShowSupplierDropdown(true)}
              className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              placeholder="Buscar proveedor..."
              autoComplete="off"
            />
            
            {/* Dropdown de proveedores */}
            {showSupplierDropdown && filteredSuppliersForFilter.length > 0 && (
              <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg max-h-32 overflow-y-auto">
                {filteredSuppliersForFilter.map((supplier, index) => (
                  <button
                    key={supplier.id}
                    type="button"
                    onClick={() => selectSupplierFromDropdown(supplier)}
                    className={`w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 text-sm ${
                      index === selectedSupplierIndex ? 'bg-blue-100 dark:bg-blue-900' : ''
                    }`}
                  >
                    {supplier.name}
                  </button>
                ))}
              </div>
            )}
            
            {/* Botón para limpiar filtro */}
            {localFilters.supplierId && (
              <button
                type="button"
                onClick={() => {
                  handleFilterChange('supplierId', '');
                  setSupplierSearchTerm('');
                }}
                className="absolute right-2 top-8 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                title="Limpiar filtro de proveedor"
              >
                ✕
              </button>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Tipo de Factura
            </label>
            <select
              value={localFilters.invoiceType || ''}
              onChange={(e) => handleFilterChange('invoiceType', e.target.value)}
              className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            >
              <option value="">Todos los tipos</option>
              <option value="invoice">Factura</option>
              <option value="credit_note">Nota de crédito</option>
            </select>
          </div>

          <div className="relative payment-status-filter">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Estados de Pago
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowPaymentStatusDropdown(!showPaymentStatusDropdown)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-left flex items-center justify-between focus:ring-2 focus:ring-blue-500"
              >
                <span className="truncate">{getSelectedPaymentStatusesText()}</span>
                <span className="ml-2 text-gray-400">▼</span>
              </button>
              
              {showPaymentStatusDropdown && (
                <div className="absolute z-20 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg">
                  <div className="max-h-32 overflow-y-auto">
                    {Object.entries(PAYMENT_STATUS_LABELS).map(([status, label]) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => handlePaymentStatusToggle(status)}
                        className={`w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors ${
                          selectedPaymentStatuses.has(status)
                            ? 'bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200'
                            : 'text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        <span className="text-sm">{label}</span>
                      </button>
                    ))}
                  </div>
                  
                  {selectedPaymentStatuses.size > 0 && (
                    <div className="border-t border-gray-200 dark:border-gray-600 p-2 bg-white dark:bg-gray-700">
                      <button
                        type="button"
                        onClick={clearPaymentStatusFilter}
                        className="w-full text-sm text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 py-1"
                      >
                        Limpiar selección
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Rango de Fechas
            </label>
            <DateRangePicker
              startDate={localFilters.startDate}
              endDate={localFilters.endDate}
              onDateChange={({ startDate, endDate }) => {
                // Actualizar todos los filtros de fecha en una sola operación
                const newFilters = { 
                  ...localFilters, 
                  startDate,
                  endDate,
                  // Limpiar filtros de mes/año cuando se usa rango personalizado
                  month: (startDate || endDate) ? null : localFilters.month,
                  year: (startDate || endDate) ? null : localFilters.year
                };
                setLocalFilters(newFilters);
                if (onFilterChange) {
                  onFilterChange(newFilters);
                }
              }}
              className="w-full"
            />
          </div>
        </div>
        
        {/* Filter Action Buttons */}
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="flex flex-wrap gap-2 items-center">
            <Button
              onClick={handleClearAllFilters}
              className="bg-gray-600 hover:bg-gray-700 text-white text-sm px-4 py-2"
            >
              🗑️ Limpiar Todos los Filtros
            </Button>
            
            <button
              onClick={() => setShowDueSoonFilter(!showDueSoonFilter)}
              className={`${
                showDueSoonFilter
                  ? 'bg-orange-600 hover:bg-orange-700 border-orange-500'
                  : 'bg-gray-600 hover:bg-gray-700 border-gray-500'
              } border text-white text-sm px-4 py-2 rounded flex items-center gap-2 transition-colors`}
              title="Mostrar solo facturas próximas a vencer (7 días) o vencidas, sin pagar"
            >
              {showDueSoonFilter ? '⚠️' : '📅'} 
              {showDueSoonFilter ? 'Vencimiento activo' : 'Próximas a vencer'}
            </button>
            
            {selectedInvoices.size > 0 && (
              <span className="text-sm text-gray-600 dark:text-gray-400 flex items-center">
                {selectedInvoices.size} seleccionada{selectedInvoices.size !== 1 ? 's' : ''}
              </span>
            )}
          </div>
          
          {/* Action Buttons - Aligned to the right */}
          <div className="flex flex-wrap gap-3">
            {onShowExcelImporter && (
              <button 
                onClick={onShowExcelImporter}
                className="group relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-lg transition-all duration-200 hover:shadow-md hover:scale-105"
                title="Importar archivo Excel"
              >
                <span className="text-base">📊</span>
                <span>Importar Excel</span>
              </button>
            )}

            <button 
              onClick={() => navigate('/suppliers')}
              className="group relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-800/30 hover:bg-amber-200 dark:hover:bg-amber-800/50 border border-amber-300 dark:border-amber-700 rounded-lg transition-all duration-200 hover:shadow-md hover:scale-105"
              title="Gestionar proveedores"
            >
              <span className="text-base">🏢</span>
              <span>Gestionar Proveedores</span>
            </button>

            {onQuickInvoice && (
              <button 
                onClick={onQuickInvoice}
                className="group relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-800/30 hover:bg-emerald-200 dark:hover:bg-emerald-800/50 border border-emerald-300 dark:border-emerald-700 rounded-lg transition-all duration-200 hover:shadow-md hover:scale-105"
                title="Crear nueva factura"
              >
                <span className="text-base">➕</span>
                <span>Nueva Factura</span>
              </button>
            )}
          </div>
        </div>
      </div>
      {/* Invoice List */}
      {/* Sorting Help */}
      {sortConfigs.length > 0 && (
        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-blue-700 dark:text-blue-300">
              <span className="font-medium">💡 Ordenamiento:</span>
              <span>Click normal = ordenar solo por esa columna</span>
              <span className="text-blue-600 dark:text-blue-400">•</span>
              <span>Ctrl/Cmd + Click = agregar criterio adicional</span>
              {sortConfigs.length > 1 && (
                <>
                  <span className="text-blue-600 dark:text-blue-400">•</span>
                  <span className="font-medium">
                    Ordenando por: {sortConfigs.map((config, index) => (
                      <span key={config.key} className="inline-flex items-center gap-1">
                        {index > 0 && ' → '}
                        <span className="bg-blue-100 dark:bg-blue-800 px-2 py-0.5 rounded text-xs">
                          {getColumnDisplayName(config.key)} {config.direction === 'asc' ? '↑' : '↓'}
                        </span>
                      </span>
                    ))}
                  </span>
                </>
              )}
            </div>
            <Button
              onClick={() => setSortConfigs([{ key: 'invoice_date', direction: 'desc' }])}
              className="text-xs px-2 py-1 bg-blue-100 hover:bg-blue-200 dark:bg-blue-800 dark:hover:bg-blue-700 text-blue-700 dark:text-blue-300"
              title="Limpiar ordenamiento"
            >
              🔄 Reset
            </Button>
          </div>
        </div>
      )}

      {/* Paginado superior */}
      {invoices.length > 0 && (
        <PaginationControls />
      )}

      <div className="overflow-x-auto">
        {invoices.length === 0 ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">
            <div className="text-4xl mb-4">📄</div>
            <p>No hay facturas para mostrar con los filtros actuales</p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 table-fixed">
            <thead className="bg-gray-100 dark:bg-gray-900 border-b-2 border-gray-300 dark:border-gray-600">
              <tr>
                <th 
                  className="w-24 px-2 py-1.5 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('invoice_date', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Fecha</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('invoice_date')}</span>
                  </div>
                </th>
                <th 
                  className="w-32 px-2 py-1.5 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('suppliers.name', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Proveedor</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('suppliers.name')}</span>
                  </div>
                </th>
                <th 
                  className="w-20 px-2 py-1.5 text-center text-xs font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('invoice_number', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Nº</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('invoice_number')}</span>
                  </div>
                </th>
                <th 
                  className="w-20 px-2 py-1.5 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('invoice_type', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Tipo</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('invoice_type')}</span>
                  </div>
                </th>
                <th 
                  className="w-20 px-2 py-1.5 text-center text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('net_amount', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Neto</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('net_amount')}</span>
                  </div>
                </th>
                <th 
                  className="w-20 px-2 py-3 text-center text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('iva_amount', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>IVA</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('iva_amount')}</span>
                  </div>
                </th>
                <th 
                  className="w-20 px-2 py-3 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('gross_income', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>IB</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('gross_income')}</span>
                  </div>
                </th>
                <th 
                  className="w-20 px-2 py-3 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('other_charges', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Otros</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('other_charges')}</span>
                  </div>
                </th>
                <th 
                  className="w-20 px-2 py-3 text-center text-xs font-bold text-red-700 dark:text-red-400 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('discount', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Desc</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('discount')}</span>
                  </div>
                </th>
                <th 
                  className="w-24 px-2 py-3 text-center text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('total_amount', e)}
                >
                  <div className="flex items-center justify-center gap-1 bg-gray-200 dark:bg-gray-700 px-2 py-1 rounded">
                    <span>Total</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('total_amount')}</span>
                  </div>
                </th>
                <th 
                  className="w-28 px-2 py-3 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('payment_status', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Estado</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('payment_status')}</span>
                  </div>
                </th>
                <th className="w-32 px-2 py-3 text-center text-xs font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">
                  Vencimiento
                </th>
                <th 
                  className="w-24 px-2 py-3 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150"
                  onClick={(e) => handleSort('payment_date', e)}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>F. Pago</span>
                    <span className="inline-block w-4 text-center leading-none">{getSortIcon('payment_date')}</span>
                  </div>
                </th>
                <th className="w-24 px-2 py-3 text-center text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {currentInvoices.map((invoice) => {
                const invoiceType = getInvoiceType(invoice);
                // Usar iva_amount (campo correcto) en lugar de iva_21/iva_10_5 (campos viejos)
                const ivaAmount = parseFloat(invoice.iva_amount || 0);
                const totalAmount = calculateInvoiceTotal(invoice);
                
                return (
                  <tr 
                    key={invoice.id} 
                    onClick={() => handleSelectInvoice(invoice.id)}
                    className={`cursor-pointer transition-colors duration-150 ${
                      selectedInvoices.has(invoice.id)
                        ? 'bg-blue-100 dark:bg-blue-900/30 border-l-4 border-blue-500'
                        : 'hover:bg-blue-50 dark:hover:bg-gray-700'
                    }`}
                  >
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs font-medium text-gray-800 dark:text-gray-100 text-center">
                      {formatDateDisplay(invoice.invoice_date)}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs font-bold text-center max-w-0">
                      {(() => {
                        // Usar colores alternados basados en el grupo de proveedor
                        const key = `${invoice.id}-${invoice.suppliers?.name || 'Sin proveedor'}`;
                        const colors = supplierColorMap.get(key) || { bg: 'bg-gray-200', text: 'text-black' };
                        
                        return (
                          <div 
                            className={`truncate px-2 py-1 rounded ${colors.bg} ${colors.text} uppercase`} 
                            title={invoice.suppliers?.name || 'N/A'}
                          >
                            {(invoice.suppliers?.name || 'N/A').toUpperCase()}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs font-semibold text-blue-700 dark:text-blue-300 text-center">
                      {invoice.invoice_number}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-center">
                      <span className={`inline-flex px-1 py-0.5 text-xs font-semibold rounded ${getTypeColor(invoiceType)}`}>
                        {getTypeLabel(invoiceType)}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs text-center font-medium text-emerald-700 dark:text-emerald-300">
                      {invoice.net_amount && parseFloat(invoice.net_amount) !== 0 ? 
                        formatAmount(parseFloat(invoice.net_amount)).replace('$', '') : '-'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs text-center font-medium text-indigo-700 dark:text-indigo-300">
                      {ivaAmount !== 0 ? formatAmount(ivaAmount).replace('$', '') : '0,00'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs text-center font-medium text-gray-700 dark:text-gray-300">
                      {invoice.gross_income && parseFloat(invoice.gross_income) !== 0 ? 
                        formatAmount(parseFloat(invoice.gross_income)).replace('$', '') : '-'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs text-center font-medium text-gray-700 dark:text-gray-300">
                      {invoice.other_charges && parseFloat(invoice.other_charges) !== 0 ? 
                        formatAmount(parseFloat(invoice.other_charges)).replace('$', '') : '-'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs text-center font-medium text-red-700 dark:text-red-400">
                      {formatDiscount(invoice)}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs text-center font-bold text-gray-900 dark:text-white">
                      <div 
                        className="bg-gray-50 dark:bg-gray-700 px-1 py-0.5 rounded text-sm cursor-help" 
                        title={`Monto sin descuentos: ${formatAmount(computeInvoiceTotals(invoice).subtotal)}`}
                      >
                        {formatAmount(totalAmount)}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs font-medium text-gray-700 dark:text-gray-300 text-center">
                      <span className={`inline-flex px-1 py-0.5 text-xs font-semibold rounded ${PAYMENT_STATUS_COLORS[invoice.payment_status] || PAYMENT_STATUS_COLORS['A pagar']}`}>
                        {PAYMENT_STATUS_LABELS[invoice.payment_status] || 'A pagar'}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs font-medium text-center">
                      <DueDateCell invoice={invoice} />
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs font-medium text-gray-700 dark:text-gray-300 text-center">
                      {invoice.payment_date ? formatDateDisplay(invoice.payment_date) : '-'}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-xs font-medium text-gray-700 dark:text-gray-300 text-right">
                      <div className="flex justify-end items-center space-x-1">
                        {/* Botones de estado rápido */}
                        <QuickStatusButtons invoice={invoice} />
                        
                        {/* Separador visual */}
                        <div className="h-4 w-px bg-gray-300 dark:bg-gray-600"></div>
                        
                        {/* Botones de edición y eliminación */}
                        <div className="flex space-x-0.5">
                          <Button
                            onClick={(e) => {
                              e.stopPropagation();
                              onEdit && onEdit(invoice);
                            }}
                            className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200 bg-transparent hover:bg-blue-50 dark:hover:bg-blue-900/20 px-1 py-0.5 text-xs"
                            title="Editar factura"
                          >
                            ✏️
                          </Button>
                          <Button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete && onDelete(invoice.id);
                            }}
                            className="text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 bg-transparent hover:bg-red-50 dark:hover:bg-red-900/20 px-1 py-0.5 text-xs"
                            title="Eliminar factura"
                          >
                            🗑️
                          </Button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Paginado inferior */}
      {invoices.length > 0 && (
        <PaginationControls  />
      )}

      {/* Footer with count */}
      {invoices.length > 0 && (
        <div className="px-4 py-3 bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700">
          <div className="text-sm text-gray-700 dark:text-gray-300">
            Mostrando {invoices.length} facturas
          </div>
        </div>
      )}

      {/* Floating Selection Summary and Bulk Actions */}
      {selectedInvoices.size > 0 && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 transition-all duration-300 ease-in-out">
          <div className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-xl shadow-2xl px-6 py-4 min-w-max">
            <div className="flex items-center gap-6">
              {/* Selection Summary */}
              <div className="flex items-center gap-3 text-sm">
                <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
                  <span className="text-lg">📋</span>
                  <span className="font-semibold">
                    {selectedInvoices.size} factura{selectedInvoices.size !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="text-gray-400 dark:text-gray-500">•</div>
                <div className="text-green-700 dark:text-green-400 font-bold">
                  ${calculateSelectedTotal().toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>

              {/* Divider */}
              <div className="h-8 w-px bg-gray-300 dark:bg-gray-600"></div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3">
                <Button
                  onClick={handleExportBankTransfer}
                  className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors shadow-lg hover:shadow-xl"
                  title={`Exportar ${selectedInvoices.size} factura${selectedInvoices.size !== 1 ? 's' : ''} a Excel para transferencias bancarias`}
                >
                  <span className="flex items-center gap-2">
                    <span>💳</span>
                    <span>Exportar Transferencias</span>
                  </span>
                </Button>

                <Button
                  onClick={handleBulkMarkAsPrepared}
                  className="px-4 py-2 text-sm bg-yellow-600 hover:bg-yellow-700 text-white font-medium rounded-lg transition-colors shadow-lg hover:shadow-xl"
                  title={`Marcar ${selectedInvoices.size} factura${selectedInvoices.size !== 1 ? 's' : ''} como preparada${selectedInvoices.size !== 1 ? 's' : ''}`}
                >
                  <span className="flex items-center gap-2">
                    <span>⚠️</span>
                    <span>Marcar como Preparado</span>
                  </span>
                </Button>
                
                <Button
                  onClick={handleBulkMarkAsPaid}
                  className="px-4 py-2 text-sm bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition-colors shadow-lg hover:shadow-xl"
                  title={`Marcar ${selectedInvoices.size} factura${selectedInvoices.size !== 1 ? 's' : ''} como pagada${selectedInvoices.size !== 1 ? 's' : ''}`}
                >
                  <span className="flex items-center gap-2">
                    <span>✅</span>
                    <span>Marcar como Pagado</span>
                  </span>
                </Button>

                <Button
                  onClick={() => setSelectedInvoices(new Set())}
                  className="px-3 py-2 text-sm bg-gray-500 hover:bg-gray-600 text-white rounded-lg transition-colors"
                  title="Deseleccionar todo"
                >
                  <span className="flex items-center gap-1">
                    <span>✖️</span>
                    <span>Limpiar</span>
                  </span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal para seleccionar fecha de pago en lotes */}
      {showBulkPaymentDateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Marcar como Pagado en Lotes
              </h3>
              <button
                onClick={() => setShowBulkPaymentDateModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                ✕
              </button>
            </div>
            
            <div className="mb-4">
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                <strong>Facturas seleccionadas:</strong> {selectedInvoices.size}<br/>
                <strong>Total a marcar como pagado:</strong> ${getSelectedInvoicesData()
                  .reduce((sum, inv) => sum + (inv.total_amount || 0), 0)
                  .toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </p>
              
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Fecha de Pago para todas las facturas <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={bulkPaymentDate}
                onChange={(e) => setBulkPaymentDate(e.target.value)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                autoFocus
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Esta fecha se aplicará a todas las facturas seleccionadas.
              </p>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={() => setShowBulkPaymentDateModal(false)}
                className="flex-1 px-4 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
              >
                Cancelar
              </button>
              <button
                onClick={processBulkMarkAsPaid}
                disabled={!bulkPaymentDate}
                className="flex-1 px-4 py-2 text-sm bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white rounded-md transition-colors"
              >
                Marcar {selectedInvoices.size} como Pagadas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para seleccionar fecha de pago */}
      {showPaymentDateModal && selectedInvoiceForPayment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Confirmar Pago
              </h3>
              <button
                onClick={() => setShowPaymentDateModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                ✕
              </button>
            </div>
            
            <div className="mb-4">
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                <strong>Factura:</strong> {selectedInvoiceForPayment.invoice_number}<br/>
                <strong>Proveedor:</strong> {selectedInvoiceForPayment.suppliers?.name}<br/>
                <strong>Monto:</strong> ${selectedInvoiceForPayment.total_amount?.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </p>
              
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Fecha de Pago <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={selectedPaymentDate}
                onChange={(e) => setSelectedPaymentDate(e.target.value)}
                className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                autoFocus
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Se asigna automáticamente la fecha actual. Puedes modificarla si es necesario.
              </p>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={() => setShowPaymentDateModal(false)}
                className="flex-1 px-4 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
              >
                Cancelar
              </button>
              <button
                onClick={handlePaymentDateConfirm}
                disabled={!selectedPaymentDate}
                className="flex-1 px-4 py-2 text-sm bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white rounded-md transition-colors"
              >
                Marcar como Pagado
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SupplierInvoiceList;
