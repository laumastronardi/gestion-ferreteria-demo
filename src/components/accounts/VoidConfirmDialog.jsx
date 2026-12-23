import React, { useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { voidInvoice, voidPayment } from '../../services/accountsApi';
import { formatDay, formatMoney } from './format';

/**
 * Confirmación de anulación de un pago o una factura. Acción irreversible: el
 * foco inicial va a Cancelar. Si el servidor la rechaza (409: única factura de
 * una operación de origen factura, o pagos que la cubren) muestra el motivo.
 *
 * `target`: { type: 'payment' | 'invoice', record } o null. onVoided(detalle).
 */
export default function VoidConfirmDialog({ target, onClose, onVoided }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);
  const [rejected, setRejected] = useState(false);
  const cancelRef = useRef(null);
  const open = Boolean(target);
  const isPayment = target?.type === 'payment';
  const record = target?.record;

  useEffect(() => {
    if (open) {
      setError(null);
      setRejected(false);
    }
  }, [open, record?.id]);

  const question = !record
    ? ''
    : isPayment
      ? `¿Anular el pago de ${formatMoney(record.amount_settled)} del ${formatDay(record.payment_date).slice(0, 5)}?`
      : `¿Anular la factura Nº ${record.invoice_number}?`;

  const handleConfirm = async () => {
    setConfirming(true);
    setError(null);
    try {
      const detail = isPayment ? await voidPayment(record.id) : await voidInvoice(record.id);
      onVoided?.(detail);
    } catch (err) {
      if (err.status === 409) setRejected(true);
      setError(err.message || 'No se pudo anular');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isPayment ? 'Anular pago' : 'Anular factura'}
      size="sm"
      initialFocusRef={cancelRef}
      busy={confirming}
    >
      {record && (
        <div className="space-y-4">
          <p>{question}</p>
          <p className="text-sm text-gray-400">Queda registrado quién y cuándo. No se puede deshacer.</p>

          <div role="alert">{error && <ErrorMessage message={error} />}</div>

          <div className="flex justify-end gap-2">
            <Button ref={cancelRef} variant="outline" onClick={onClose} disabled={confirming}>
              {rejected ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!rejected && (
              <Button variant="danger" onClick={handleConfirm} disabled={confirming} aria-busy={confirming}>
                {confirming ? 'Anulando…' : 'Anular'}
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
