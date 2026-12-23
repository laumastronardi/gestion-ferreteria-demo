import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Layout';
import OperationsTable from '../components/accounts/OperationsTable';
import CustomersTable from '../components/accounts/CustomersTable';
import CustomerFormModal from '../components/accounts/CustomerFormModal';
import NewBudgetModal from '../components/accounts/NewBudgetModal';
import ApproveConfirmDialog from '../components/accounts/ApproveConfirmDialog';
import InvoiceFormModal from '../components/accounts/InvoiceFormModal';
import CollectionsPanel from '../components/accounts/CollectionsPanel';
import CollectionsSummary from '../components/accounts/CollectionsSummary';
import PaymentModal from '../components/accounts/PaymentModal';
import SendDocumentModal from '../components/accounts/SendDocumentModal';
import { canCollect, matchesStatusFilter, WITH_BALANCE_FILTER } from '../components/accounts/format';
import { listCustomers, listOperations, getVersionPdfUrl, getAccountsSummary, getSettings } from '../services/accountsApi';

const TABS = [
  { id: 'operaciones', label: 'Operaciones' },
  { id: 'clientes', label: 'Clientes' },
];

const TOAST_MS = 4000;
/** Un toast con acción queda más tiempo para que dé a usarla. */
const TOAST_ACTION_MS = 10000;

/**
 * Cuentas corrientes. Dos pestañas: Operaciones (por defecto) y Clientes.
 * Etapa 2: "Nueva factura", el panel de facturas y pagos, el resumen para
 * cobrar y una acción principal por fila que encadena el flujo
 * (Aprobar → Facturar → Cobrar).
 */
export default function AccountsView() {
  const [tab, setTab] = useState('operaciones');
  const tabRefs = useRef({});

  const [customers, setCustomers] = useState([]);
  const [customersLoading, setCustomersLoading] = useState(true);
  const [customersError, setCustomersError] = useState(null);

  const [operations, setOperations] = useState([]);
  const [opsLoading, setOpsLoading] = useState(true);
  const [opsError, setOpsError] = useState(null);
  const [filters, setFilters] = useState({ status: '', customerId: '' });
  const [invoicingOp, setInvoicingOp] = useState(null);
  const [payingOp, setPayingOp] = useState(null);
  const [summary, setSummary] = useState(null);
  const [cashDiscountPct, setCashDiscountPct] = useState(10);

  const [newBudgetOpen, setNewBudgetOpen] = useState(false);
  const [newInvoiceOpen, setNewInvoiceOpen] = useState(false);
  const [collectionsOp, setCollectionsOp] = useState(null);
  const [customerModal, setCustomerModal] = useState({ open: false, customer: null });
  const [approving, setApproving] = useState(null);
  const [openingPdfId, setOpeningPdfId] = useState(null);
  const [sendingDoc, setSendingDoc] = useState(null);

  const [toast, setToast] = useState(null); // { kind: 'ok' | 'error', text, action?: { label, onClick } }
  const toastTimer = useRef(null);

  const showToast = useCallback((text, kind = 'ok', action = null) => {
    clearTimeout(toastTimer.current);
    setToast({ text, kind, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? TOAST_ACTION_MS : TOAST_MS);
  }, []);

  const dismissToast = () => {
    clearTimeout(toastTimer.current);
    setToast(null);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const loadCustomers = useCallback(async () => {
    setCustomersLoading(true);
    try {
      setCustomers(await listCustomers());
      setCustomersError(null);
    } catch (err) {
      setCustomersError(err.message || 'No se pudieron cargar los clientes');
    } finally {
      setCustomersLoading(false);
    }
  }, []);

  const loadOperations = useCallback(async () => {
    setOpsLoading(true);
    try {
      setOperations(await listOperations({ status: filters.status, customerId: filters.customerId }));
      setOpsError(null);
    } catch (err) {
      setOpsError(err.message || 'No se pudieron cargar las operaciones');
    } finally {
      setOpsLoading(false);
    }
  }, [filters]);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await getAccountsSummary());
    } catch {
      // El resumen es complementario: si falla, el listado sigue funcionando.
      setSummary(null);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
    getSettings()
      .then((rows) => {
        const row = rows.find((r) => r.setting_key === 'cash_discount_pct');
        if (row) setCashDiscountPct(Number(row.int_value));
      })
      .catch(() => {});
  }, [loadCustomers]);

  // Cualquier cambio en las operaciones (alta, factura, pago, anulación) puede mover los totales.
  useEffect(() => {
    loadSummary();
  }, [operations, loadSummary]);

  const balancesByCustomer = useMemo(
    () => new Map((summary?.by_customer || []).map((c) => [c.customer_id, c])),
    [summary]
  );

  useEffect(() => {
    loadOperations();
  }, [loadOperations]);

  const upsertCustomer = (c) =>
    setCustomers((list) => {
      const rest = list.filter((x) => x.id !== c.id);
      return [...rest, c].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    });

  const replaceOperation = (op) => setOperations((list) => list.map((x) => (x.id === op.id ? op : x)));

  const matchesFilters = (op) =>
    matchesStatusFilter(op, filters.status) && (!filters.customerId || filters.customerId === String(op.customer_id));

  /** Reemplaza la fila y la saca si con el cambio dejó de coincidir con el filtro. */
  const applyRowUpdate = (op) =>
    setOperations((list) =>
      matchesFilters(op) ? list.map((x) => (x.id === op.id ? op : x)) : list.filter((x) => x.id !== op.id)
    );

  /** Después de facturar: a un cliente de contado se le ofrece registrar el pago en el momento. */
  const offerPaymentAfterInvoice = (op) => {
    const text = `Factura de ${op.customer_name} cargada: operación Facturada.`;
    if (canCollect(op) && op.payment_type === 'contado') {
      showToast(text, 'ok', { label: 'Registrar pago', onClick: () => setPayingOp(op) });
    } else {
      showToast(text);
    }
  };

  // ---- pestañas (flechas izquierda/derecha, Inicio/Fin)
  const onTabKeyDown = (e) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next = null;
    if (e.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
    else if (e.key === 'ArrowLeft') next = TABS[(i - 1 + TABS.length) % TABS.length];
    else if (e.key === 'Home') next = TABS[0];
    else if (e.key === 'End') next = TABS[TABS.length - 1];
    if (!next) return;
    e.preventDefault();
    setTab(next.id);
    tabRefs.current[next.id]?.focus();
  };

  // ---- acciones
  const handleOpenPdf = async (op) => {
    // La pestaña se abre en el clic (sincrónico) para que el bloqueador de
    // popups no la frene; la URL firmada se carga cuando llega.
    const win = window.open('', '_blank');
    if (win) win.opener = null;
    setOpeningPdfId(op.version_id);
    try {
      const { url } = await getVersionPdfUrl(op.version_id);
      if (win) win.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (err) {
      win?.close();
      showToast(err.message || 'No se pudo abrir el PDF', 'error');
    } finally {
      setOpeningPdfId(null);
    }
  };

  const handleSendBudget = (op) =>
    setSendingDoc({
      document: 'presupuesto',
      id: op.version_id,
      number: op.budget_number,
      amount: op.total_amount,
      customer: customers.find((c) => c.id === op.customer_id) || null,
      customerName: op.customer_name,
    });

  const handleBudgetCreated = (op) => {
    setNewBudgetOpen(false);
    if (matchesFilters(op)) setOperations((list) => [op, ...list.filter((x) => x.id !== op.id)]);
    showToast(`Presupuesto de ${op.customer_name} cargado como Pendiente.`);
  };

  const handleInvoiceOperationCreated = (op) => {
    setNewInvoiceOpen(false);
    if (matchesFilters(op)) setOperations((list) => [op, ...list.filter((x) => x.id !== op.id)]);
    else loadSummary();
    offerPaymentAfterInvoice(op);
  };

  /** El panel de cobros avisa cada cambio con la fila actualizada (saldo, vencimiento, estado). */
  const handleCollectionsChanged = useCallback(
    (op) => {
      setOperations((list) => {
        if (!list.some((x) => x.id === op.id)) return list;
        // Si con el cambio deja de coincidir con el filtro, sale al cerrar el panel (ver onClose).
        return list.map((x) => (x.id === op.id ? op : x));
      });
    },
    []
  );

  /** "Facturar" desde la fila: adjunta la factura y la fila pasa a Facturada con su saldo. */
  const handleRowInvoiceSaved = (detail) => {
    setInvoicingOp(null);
    applyRowUpdate(detail.operation);
    offerPaymentAfterInvoice(detail.operation);
  };

  /** "Cobrar" desde la fila (o desde el toast): registra el pago sin pasar por el detalle. */
  const handlePaymentSaved = (detail) => {
    setPayingOp(null);
    applyRowUpdate(detail.operation);
    const { customer_name: name, status } = detail.operation;
    showToast(status === 'pagada' ? `Operación de ${name} pagada.` : `Pago de ${name} registrado.`);
  };

  const handleCollectionsClosed = () => {
    setCollectionsOp(null);
    if (filters.status) setOperations((list) => list.filter(matchesFilters));
  };

  const handleApproved = (op, { thenInvoice = false } = {}) => {
    setApproving(null);
    applyRowUpdate(op);
    if (thenInvoice) {
      // "Aprobar y facturar": sigue directo a la carga de la factura.
      setInvoicingOp(op);
      return;
    }
    showToast(`Presupuesto de ${op.customer_name} aprobado.`, 'ok', {
      label: 'Facturar ahora',
      onClick: () => setInvoicingOp(op),
    });
  };

  /** Desde Clientes: sus operaciones con saldo pendiente. */
  const handleViewCustomerOperations = (c) => {
    setFilters({ status: WITH_BALANCE_FILTER, customerId: String(c.id) });
    setTab('operaciones');
    tabRefs.current.operaciones?.focus();
  };

  const handleCustomerSaved = (c) => {
    const isEdit = Boolean(customerModal.customer);
    setCustomerModal({ open: false, customer: null });
    upsertCustomer(c);
    // El nombre del cliente aparece en las operaciones: refrescar si se editó.
    if (isEdit) loadOperations();
    showToast(isEdit ? `Cliente ${c.name} actualizado.` : `Cliente ${c.name} creado.`);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h1 className="text-2xl font-bold">Cuentas</h1>
          {tab === 'operaciones' ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setNewInvoiceOpen(true)}>+ Nueva factura</Button>
              <Button onClick={() => setNewBudgetOpen(true)}>+ Nuevo presupuesto</Button>
            </div>
          ) : (
            <Button onClick={() => setCustomerModal({ open: true, customer: null })}>+ Nuevo cliente</Button>
          )}
        </div>

        <div role="tablist" aria-label="Secciones de cuentas" className="flex gap-1 border-b border-gray-700 mb-4">
          {TABS.map((t) => {
            const selected = tab === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                type="button"
                role="tab"
                id={`accounts-tab-${t.id}`}
                aria-selected={selected}
                aria-controls={`accounts-panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={onTabKeyDown}
                className={`px-4 py-2 -mb-px border-b-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 rounded-t ${
                  selected ? 'border-brand-500 text-white' : 'border-transparent text-gray-400 hover:text-gray-200'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id="accounts-panel-operaciones"
          aria-labelledby="accounts-tab-operaciones"
          hidden={tab !== 'operaciones'}
          tabIndex={0}
          className="focus-visible:outline-none"
        >
          <OperationsTable
            operations={operations}
            customers={customers}
            filters={filters}
            onFiltersChange={setFilters}
            loading={opsLoading}
            error={opsError}
            onRetry={loadOperations}
            onNew={() => setNewBudgetOpen(true)}
            onApprove={setApproving}
            onOpenPdf={handleOpenPdf}
            openingPdfId={openingPdfId}
            onSend={handleSendBudget}
            onOpenCollections={setCollectionsOp}
            onInvoice={setInvoicingOp}
            onCollect={setPayingOp}
            summary={
              <CollectionsSummary
                summary={summary}
                customerId={filters.customerId}
                activeStatus={filters.status}
                onSelect={(status) => setFilters((f) => ({ ...f, status }))}
              />
            }
          />
        </div>

        <div
          role="tabpanel"
          id="accounts-panel-clientes"
          aria-labelledby="accounts-tab-clientes"
          hidden={tab !== 'clientes'}
          tabIndex={0}
          className="focus-visible:outline-none"
        >
          <CustomersTable
            customers={customers}
            balances={balancesByCustomer}
            onViewOperations={handleViewCustomerOperations}
            loading={customersLoading}
            error={customersError}
            onRetry={loadCustomers}
            onNew={() => setCustomerModal({ open: true, customer: null })}
            onEdit={(c) => setCustomerModal({ open: true, customer: c })}
          />
        </div>
      </Card>

      <div aria-live="polite" role="status" className="fixed bottom-4 right-4 z-[60] max-w-sm">
        {toast && (
          <div
            className={`px-4 py-3 rounded shadow-lg text-sm ${
              toast.kind === 'error' ? 'bg-red-900/90 border border-red-500 text-red-100' : 'bg-gray-700 border border-gray-500 text-gray-100'
            }`}
          >
            <div className="flex items-center gap-3">
              <span>{toast.text}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    const { onClick } = toast.action;
                    dismissToast();
                    onClick();
                  }}
                  className="shrink-0 font-semibold text-brand-300 underline underline-offset-2 hover:text-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 rounded"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <NewBudgetModal
        open={newBudgetOpen}
        onClose={() => setNewBudgetOpen(false)}
        customers={customers}
        onCustomerCreated={upsertCustomer}
        onCreated={handleBudgetCreated}
      />

      <InvoiceFormModal
        open={newInvoiceOpen}
        mode="new"
        customers={customers}
        onCustomerCreated={upsertCustomer}
        onClose={() => setNewInvoiceOpen(false)}
        onSaved={handleInvoiceOperationCreated}
      />

      <InvoiceFormModal
        open={Boolean(invoicingOp)}
        mode="attach"
        operation={invoicingOp}
        customers={customers}
        onClose={() => setInvoicingOp(null)}
        onSaved={handleRowInvoiceSaved}
      />

      <PaymentModal
        open={Boolean(payingOp)}
        operation={payingOp}
        defaultDiscountPct={cashDiscountPct}
        onClose={() => setPayingOp(null)}
        onConflict={loadOperations}
        onSaved={handlePaymentSaved}
      />

      <CollectionsPanel
        operation={collectionsOp}
        customers={customers}
        onClose={handleCollectionsClosed}
        onChanged={handleCollectionsChanged}
        showToast={showToast}
      />

      <SendDocumentModal
        doc={sendingDoc}
        onClose={() => setSendingDoc(null)}
        onSent={(text) => {
          setSendingDoc(null);
          showToast(text);
        }}
      />

      <CustomerFormModal
        open={customerModal.open}
        customer={customerModal.customer}
        onClose={() => setCustomerModal({ open: false, customer: null })}
        onSaved={handleCustomerSaved}
      />

      <ApproveConfirmDialog
        operation={approving}
        onClose={() => setApproving(null)}
        onApproved={handleApproved}
        onConflict={replaceOperation}
      />
    </div>
  );
}
