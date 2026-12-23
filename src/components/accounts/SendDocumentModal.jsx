import React, { useEffect, useRef, useState } from 'react';
import { ChatBubbleLeftRightIcon, EnvelopeIcon } from '@heroicons/react/24/outline';
import Modal from './Modal';
import { Field, inputClass } from './fields';
import { Button } from '../ui/Button';
import { ErrorMessage } from '../ui/Layout';
import { getSendStatus, sendDocumentMail, fetchDocumentFile, getInvoicePdfUrl, getVersionPdfUrl } from '../../services/accountsApi';
import { whatsappNumber, documentMessage, documentFileName } from './sendDocument';
import { formatMoney } from './format';

/**
 * Envío del PDF de un presupuesto o una factura al cliente, adjunto:
 * - Mail: lo manda el servidor con el PDF adjunto. Habilitado si el cliente tiene mail.
 * - WhatsApp: menú Compartir del dispositivo con el archivo (celular, Chrome en
 *   Windows); donde no existe, descarga el PDF y abre el chat del cliente para
 *   adjuntarlo. Habilitado si el cliente tiene teléfono.
 *
 * `doc`: { document: 'presupuesto'|'factura', id, number, amount, customer, customerName }.
 * Si el cliente tiene mail, el mail va primero; si no, WhatsApp.
 */
export default function SendDocumentModal({ doc, onClose, onSent }) {
  const open = Boolean(doc);
  const [message, setMessage] = useState('');
  const [mailStatus, setMailStatus] = useState(null); // null = consultando
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showOpenPdf, setShowOpenPdf] = useState(false);
  const downloadUrlRef = useRef(null);

  const email = doc?.customer?.email || '';
  const waNumber = whatsappNumber(doc?.customer?.phone);
  const fileName = doc ? documentFileName(doc) : '';

  useEffect(() => {
    if (!open) return undefined;
    setMessage(documentMessage(doc));
    setError(null);
    setNotice(null);
    setShowOpenPdf(false);
    setFile(null);
    setFileError(null);
    setMailStatus(null);

    const ctrl = new AbortController();
    getSendStatus()
      .then((s) => !ctrl.signal.aborted && setMailStatus(s))
      .catch(() => !ctrl.signal.aborted && setMailStatus({ mail_configured: false }));
    // El archivo se baja al abrir: el menú Compartir exige que se llame en el
    // mismo clic, sin esperar una descarga.
    if (waNumber) {
      fetchDocumentFile({ document: doc.document, id: doc.id, fileName, signal: ctrl.signal })
        .then((f) => !ctrl.signal.aborted && setFile(f))
        .catch((err) => !ctrl.signal.aborted && err.name !== 'AbortError' && setFileError(err.message || 'No se pudo descargar el PDF'));
    }
    return () => {
      ctrl.abort();
      if (downloadUrlRef.current) URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, doc?.document, doc?.id]);

  if (!doc) return null;

  const label = doc.document === 'factura' ? 'factura' : 'presupuesto';
  const name = doc.customerName || doc.customer?.name || '';
  const mailConfigured = mailStatus?.mail_configured;
  const canShareFile = Boolean(file && navigator.canShare?.({ files: [file] }));
  const preferWhatsapp = !email;

  const handleMail = async () => {
    setError(null);
    setNotice(null);
    setSending(true);
    try {
      await sendDocumentMail({ document: doc.document, id: doc.id, to: email, message });
      onSent?.(`Mail enviado a ${email} con el ${label} adjunto.`);
    } catch (err) {
      setError(err.body?.fields?.to || err.message || 'No se pudo enviar el mail');
    } finally {
      setSending(false);
    }
  };

  const downloadFile = () => {
    if (!file) return false;
    if (!downloadUrlRef.current) downloadUrlRef.current = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = downloadUrlRef.current;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  };

  // Sin el archivo (p. ej. el bucket no permite GET por CORS): se abre el PDF en
  // una pestaña para guardarlo y adjuntarlo a mano.
  const openPdfTab = async () => {
    const win = window.open('', '_blank');
    if (win) win.opener = null;
    try {
      const { url } = doc.document === 'factura' ? await getInvoicePdfUrl(doc.id) : await getVersionPdfUrl(doc.id);
      if (win) win.location.href = url;
      else window.open(url, '_blank', 'noopener');
    } catch (err) {
      win?.close();
      setError(err.message || 'No se pudo abrir el PDF');
    }
  };

  const openChat = () => {
    const downloaded = downloadFile();
    setShowOpenPdf(!downloaded);
    window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
    setNotice(
      downloaded
        ? `Se descargó "${fileName}" y se abrió el chat de ${name}. Adjuntalo con el clip → Documento.`
        : `Se abrió el chat de ${name}. Adjuntá el PDF del ${label} con el clip → Documento.`
    );
  };

  const handleWhatsapp = async () => {
    setError(null);
    setNotice(null);
    if (!canShareFile) {
      openChat();
      return;
    }
    try {
      await navigator.share({ files: [file], text: message });
      onSent?.(`${label[0].toUpperCase()}${label.slice(1)} compartido.`);
    } catch (err) {
      if (err?.name === 'AbortError') return; // cerró el menú sin compartir
      openChat();
    }
  };

  const mailHint = !email
    ? 'El cliente no tiene mail cargado (se carga en Clientes).'
    : mailStatus && !mailConfigured
      ? 'El envío de mails no está configurado en el servidor.'
      : `Se manda a ${email} con el PDF adjunto.`;

  const waHint = !waNumber
    ? doc.customer?.phone
      ? `El teléfono cargado (${doc.customer.phone}) no parece un celular válido.`
      : 'El cliente no tiene teléfono cargado (se carga en Clientes).'
    : fileError
      ? `${fileError}. Se abre el chat para que lo adjuntes a mano.`
      : !file
        ? 'Preparando el PDF…'
        : canShareFile
          ? `Elegí WhatsApp y el chat de ${name}: el PDF va adjunto.`
          : `Se descarga el PDF y se abre el chat de ${name} para adjuntarlo.`;

  const mailButton = (
    <div className="space-y-1">
      <Button
        variant={preferWhatsapp ? 'outline' : 'primary'}
        onClick={handleMail}
        disabled={!email || !mailConfigured || sending}
        aria-busy={sending}
        aria-describedby="send-mail-hint"
        className="w-full inline-flex items-center justify-center gap-2"
      >
        <EnvelopeIcon className="w-5 h-5" aria-hidden="true" />
        {sending ? 'Enviando…' : 'Enviar por mail'}
      </Button>
      <p id="send-mail-hint" className="text-sm text-gray-400">{mailHint}</p>
    </div>
  );

  const waButton = (
    <div className="space-y-1">
      <Button
        variant={preferWhatsapp ? 'primary' : 'outline'}
        onClick={handleWhatsapp}
        disabled={!waNumber || (!file && !fileError) || sending}
        aria-describedby="send-wa-hint"
        className="w-full inline-flex items-center justify-center gap-2"
      >
        <ChatBubbleLeftRightIcon className="w-5 h-5" aria-hidden="true" />
        Enviar por WhatsApp
      </Button>
      <p id="send-wa-hint" className="text-sm text-gray-400" aria-live="polite">{waHint}</p>
      {canShareFile && (
        <button
          type="button"
          onClick={openChat}
          className="text-sm text-brand-300 underline underline-offset-2 hover:text-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 rounded"
        >
          O descargar el PDF y abrir el chat de {name}
        </button>
      )}
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title={`Enviar ${label} · ${name}`} busy={sending}>
      <div className="space-y-4">
        <p className="text-sm text-gray-300">
          {label[0].toUpperCase() + label.slice(1)}
          {doc.number ? ` Nº ${doc.number}` : ''}
          {doc.amount != null ? ` · ${formatMoney(doc.amount)}` : ''} · <span className="text-gray-400">{fileName}</span>
        </p>

        <Field id="send-message" label="Mensaje">
          {(aria) => (
            <textarea
              id="send-message"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={inputClass}
              maxLength={5000}
              {...aria}
            />
          )}
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {preferWhatsapp ? (
            <>
              {waButton}
              {mailButton}
            </>
          ) : (
            <>
              {mailButton}
              {waButton}
            </>
          )}
        </div>

        <div role="alert">{error && <ErrorMessage message={error} />}</div>
        {notice && (
          <p className="text-sm text-gray-200 bg-gray-700/60 border border-gray-600 rounded p-2" role="status">
            {notice}
            {showOpenPdf && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={openPdfTab}
                  className="font-semibold text-brand-300 underline underline-offset-2 hover:text-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 rounded"
                >
                  Abrir el PDF
                </button>
              </>
            )}
          </p>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Cerrar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
