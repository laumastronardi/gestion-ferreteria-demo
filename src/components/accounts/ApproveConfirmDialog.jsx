import React, { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { approveOperation } from '../../services/accountsApi';
import { formatDay, formatMoney } from './format';

/**
 * Confirmación de aprobación. Si otro usuario la aprobó antes (409), muestra
 * quién y entrega la fila actualizada para refrescar la tabla.
 */
export default function ApproveConfirmDialog({ operation, onClose, onApproved, onConflict }) {
  const [confirming, setConfirming] = useState(null); // null | 'approve' | 'invoice'
  const [error, setError] = useState(null);
  const [conflict, setConflict] = useState(false);
  const cancelRef = useRef(null);
  const open = Boolean(operation);

  useEffect(() => {
    if (open) {
      setError(null);
      setConflict(false);
    }
  }, [open, operation?.id]);

  /** thenInvoice: "Aprobar y facturar" abre la carga de la factura al terminar. */
  const handleConfirm = async (thenInvoice = false) => {
    setConfirming(thenInvoice ? 'invoice' : 'approve');
    setError(null);
    try {
      const updated = await approveOperation(operation.id);
      onApproved?.(updated, { thenInvoice });
    } catch (err) {
      if (err.status === 409) {
        setConflict(true);
        if (err.body?.data) onConflict?.(err.body.data);
      }
      setError(err.message || 'No se pudo aprobar el presupuesto');
    } finally {
      setConfirming(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Aprobar presupuesto" size="sm" initialFocusRef={cancelRef} busy={Boolean(confirming)}>
      {operation && (
        <div className="space-y-4">
          <p>
            ¿Marcar el presupuesto de <strong>{operation.customer_name}</strong> como aprobado?
          </p>
          <dl className="text-sm text-gray-300 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1">
            <dt>Fecha</dt>
            <dd>{formatDay(operation.budget_date)}</dd>
            {operation.budget_number && (
              <>
                <dt>Nº</dt>
                <dd>{operation.budget_number}</dd>
              </>
            )}
            <dt>Total</dt>
            <dd>{formatMoney(operation.total_amount)}</dd>
          </dl>
          <p className="text-sm text-gray-400">
            Se registra la fecha y tu usuario. No se puede deshacer. Si ya tenés la factura, “Aprobar y facturar” te lleva directo a cargarla.
          </p>

          <div role="alert">{error && <ErrorMessage message={error} />}</div>

          <div className="flex justify-end gap-2">
            <Button ref={cancelRef} variant="outline" onClick={onClose} disabled={Boolean(confirming)}>
              {conflict ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!conflict && (
              <>
                <Button variant="outline" onClick={() => handleConfirm(false)} disabled={Boolean(confirming)} aria-busy={confirming === 'approve'}>
                  {confirming === 'approve' ? 'Aprobando…' : 'Solo aprobar'}
                </Button>
                <Button variant="success" onClick={() => handleConfirm(true)} disabled={Boolean(confirming)} aria-busy={confirming === 'invoice'}>
                  {confirming === 'invoice' ? 'Aprobando…' : 'Aprobar y facturar'}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
