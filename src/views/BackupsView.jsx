import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card, LoadingSpinner, ErrorMessage } from '../components/ui/Layout';
import { USE_LOCAL } from '../api/client';
import { listBackups, dispatchBackup, getBackupDownloadUrl } from '../services/api/backupsApi';

const POLL_INTERVAL_MS = USE_LOCAL ? 1000 : 30 * 1000;
const POLL_MAX_MS = 10 * 60 * 1000;

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const formatDate = (iso) => dateFormatter.format(new Date(iso)).replace(',', '');

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('es-AR')} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
}

function OrigenChip({ origen }) {
  const manual = origen === 'manual';
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
        manual ? 'bg-purple-600/30 text-purple-100 border border-purple-400/40' : 'bg-gray-700 text-gray-200 border border-gray-600'
      }`}
    >
      {manual ? 'Manual' : 'Automático'}
    </span>
  );
}

export default function BackupsView() {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [dispatching, setDispatching] = useState(false);
  // tracking: null | { since, status: 'en_curso' | 'listo' | 'demorado', readyAt? }
  const [tracking, setTracking] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [downloadingKey, setDownloadingKey] = useState(null);

  const downloadButtons = useRef({});

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await listBackups();
      setBackups(data);
      setLoadError(null);
      return data;
    } catch (err) {
      setLoadError(err.message || 'No se pudieron cargar los backups');
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Mientras hay un backup manual en curso, refrescar cada 30 s (máx. 10 min)
  // hasta ver aparecer un backup manual posterior al disparo.
  useEffect(() => {
    if (tracking?.status !== 'en_curso') return undefined;

    const sinceMs = Date.parse(tracking.since);
    const check = async () => {
      const data = await load({ silent: true });
      const nuevo = data?.find((b) => b.origen === 'manual' && Date.parse(b.createdAt) >= sinceMs);
      if (nuevo) {
        setTracking({ ...tracking, status: 'listo', readyAt: nuevo.createdAt });
      } else if (Date.now() - sinceMs >= POLL_MAX_MS) {
        setTracking({ ...tracking, status: 'demorado' });
      }
    };

    const id = setInterval(check, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [tracking, load]);

  const handleDispatch = async () => {
    setDispatching(true);
    setActionError(null);
    try {
      const res = await dispatchBackup();
      setTracking({ since: res?.requestedAt || new Date().toISOString(), status: 'en_curso' });
    } catch (err) {
      setActionError(err.message || 'No se pudo iniciar el backup');
      setTracking(null);
    } finally {
      setDispatching(false);
    }
  };

  const handleDownload = async (backup) => {
    setDownloadingKey(backup.key);
    setActionError(null);
    try {
      const { url } = await getBackupDownloadUrl(backup.key);
      const link = document.createElement('a');
      link.href = url;
      link.download = backup.fileName;
      link.click();
    } catch (err) {
      setActionError(err.message || 'No se pudo preparar la descarga');
      // Si el backup venció entre el listado y el clic, el refresco lo saca de la lista.
      load({ silent: true });
      // Hay un botón por layout (tabla / tarjetas); devolver el foco al visible.
      ['table', 'list']
        .map((layout) => downloadButtons.current[`${backup.key}|${layout}`])
        .find((el) => el && el.offsetParent !== null)
        ?.focus();
    } finally {
      setDownloadingKey(null);
    }
  };

  const statusMessage = (() => {
    if (!tracking) return '';
    if (tracking.status === 'en_curso') {
      return 'Backup iniciado. Puede tardar unos minutos; esta lista se actualiza sola.';
    }
    if (tracking.status === 'listo') return `Listo: backup del ${formatDate(tracking.readyAt)}.`;
    return 'El backup no apareció todavía. Revisá en unos minutos o en la pestaña Actions de GitHub.';
  })();

  const downloadLabel = (b) => `Descargar backup del ${formatDate(b.createdAt)}`;

  const renderDownloadButton = (b, layout, className = '') => {
    const busy = downloadingKey === b.key;
    return (
      <Button
        ref={(el) => {
          downloadButtons.current[`${b.key}|${layout}`] = el;
        }}
        variant="outline"
        size="sm"
        onClick={() => handleDownload(b)}
        disabled={busy}
        aria-busy={busy}
        aria-label={downloadLabel(b)}
        className={className}
      >
        {busy ? 'Preparando…' : 'Descargar'}
      </Button>
    );
  };

  return (
    <div className="max-w-5xl mx-auto">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl font-bold">Copias de seguridad</h1>
            <p className="text-sm text-gray-400 mt-1">
              {USE_LOCAL
                ? 'En la demo son un archivo JSON con tus datos · se conservan las últimas 5'
                : 'Backup automático todos los días a las 03:00 · se conservan 30 días'}
            </p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              variant="secondary"
              onClick={() => load()}
              disabled={loading}
              className="w-full sm:w-auto"
            >
              Actualizar
            </Button>
            <Button
              variant="primary"
              onClick={handleDispatch}
              disabled={dispatching || tracking?.status === 'en_curso'}
              aria-busy={dispatching}
              className="w-full sm:w-auto"
            >
              {dispatching ? 'Iniciando…' : 'Hacer backup ahora'}
            </Button>
          </div>
        </div>

        <div role="status" aria-live="polite" className="mt-4">
          {statusMessage && (
            <div
              className={`px-4 py-3 rounded border text-sm ${
                tracking?.status === 'demorado'
                  ? 'bg-yellow-900/30 border-yellow-600/50 text-yellow-100'
                  : 'bg-blue-900/30 border-blue-500/40 text-blue-100'
              }`}
            >
              {statusMessage}
            </div>
          )}
        </div>

        <div role="alert" className="mt-4 empty:mt-0">
          {actionError && <ErrorMessage message={actionError} />}
        </div>

        <div className="mt-6">
          {loading ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner size="lg" />
              <span className="sr-only">Cargando backups…</span>
            </div>
          ) : loadError ? (
            <div role="alert" className="space-y-3">
              <ErrorMessage message={loadError} />
              <Button variant="secondary" onClick={() => load()}>
                Reintentar
              </Button>
            </div>
          ) : backups.length === 0 ? (
            <p className="text-gray-300 py-8 text-center">
              Todavía no hay copias de seguridad. {!USE_LOCAL && 'La primera automática se genera esta noche. '}
              Podés crear una con &ldquo;Hacer backup ahora&rdquo;.
            </p>
          ) : (
            <>
              <table className="hidden sm:table w-full text-sm">
                <caption className="sr-only">Copias de seguridad disponibles</caption>
                <thead>
                  <tr className="text-left text-gray-400 border-b border-gray-700">
                    <th scope="col" className="py-2 pr-4 font-medium">Fecha</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Origen</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Tamaño</th>
                    <th scope="col" className="py-2 font-medium">
                      <span className="sr-only">Acción</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {backups.map((b) => (
                    <tr key={b.key} className="border-b border-gray-700/60 last:border-0">
                      <td className="py-3 pr-4">
                        <time dateTime={b.createdAt}>{formatDate(b.createdAt)}</time>
                      </td>
                      <td className="py-3 pr-4">
                        <OrigenChip origen={b.origen} />
                      </td>
                      <td className="py-3 pr-4 text-gray-300">{formatSize(b.size)}</td>
                      <td className="py-3 text-right">{renderDownloadButton(b, 'table')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="sm:hidden space-y-3" aria-label="Copias de seguridad disponibles">
                {backups.map((b) => (
                  <li key={b.key} className="rounded-lg border border-gray-700 p-4">
                    <time dateTime={b.createdAt} className="font-semibold block">
                      {formatDate(b.createdAt)}
                    </time>
                    <div className="mt-1 flex items-center gap-2 text-sm text-gray-300">
                      <OrigenChip origen={b.origen} />
                      <span>{formatSize(b.size)}</span>
                    </div>
                    {renderDownloadButton(b, 'list', 'mt-3 w-full')}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
