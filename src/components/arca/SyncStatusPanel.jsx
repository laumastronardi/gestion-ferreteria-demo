import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Card } from '../ui/Layout';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormFields';
import { getArcaStatus, dispatchArcaSync } from '../../services/api/arcaApi';
import { formatRunTime, timeAgo } from '../../utils/dateTime';
import { StatusChip } from './StatusChip';
import { STATUS_COLORS } from '../clover/paymentColors';

const money = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n || 0);

const CORRIDA_VIEJA_DIAS = 14; // la cadencia es semanal; el doble sin corridas es sospechoso
const RUNNING_ABANDONADO_HORAS = 2; // ni el backfill más largo debería tardar esto
const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 3 * 60 * 1000; // sin novedades en 3 min: "no se confirmó", no "falló"

/** `created_at` llega sin zona desde MySQL (ver dateTime.js → parseUtc). */
function horasDesde(fechaSinZona) {
  if (!fechaSinZona) return Infinity;
  const iso = `${String(fechaSinZona).replace(' ', 'T')}Z`;
  return (Date.now() - new Date(iso).getTime()) / 3600000;
}

const diasDesde = (fechaSinZona) => horasDesde(fechaSinZona) / 24;

const RANGO_MAX_DIAS = 365; // mismo tope que el portal acepta por consulta
const RANGO_VACIO = { from: '', to: '' };

/** @returns {string|null} mensaje de error, o null si el rango es válido (o está vacío) */
function validarRango({ from, to }) {
  if (!from && !to) return null;
  if (!from || !to) return 'Completá las dos fechas, o ninguna para usar la ventana por defecto.';
  if (from > to) return '"Desde" no puede ser posterior a "Hasta".';
  const dias = (new Date(to) - new Date(from)) / 86400000 + 1;
  if (dias > RANGO_MAX_DIAS) return `El rango no puede superar los ${RANGO_MAX_DIAS} días (son ${dias}).`;
  return null;
}

/**
 * Panel de estado de la sincronización con ARCA: última corrida, resultado,
 * cantidades por dirección, historial, y el disparador manual.
 *
 * El disparo manual es asíncrono — a diferencia de `CloverSyncView`, donde el
 * botón sincroniza y la misma respuesta trae el resultado. Acá la ingesta
 * vive en un worker externo (Playwright no entra en la función serverless),
 * así que el botón **pide** una corrida vía `POST /api/arca/dispatch` y el
 * resultado se descubre haciendo polling de `GET /api/arca/status` hasta que
 * aparece una corrida nueva que ya no está `running`.
 */
export default function SyncStatusPanel() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchState, setDispatchState] = useState(null); // null | 'solicitada' | 'sin_confirmar'
  const [rango, setRango] = useState(RANGO_VACIO);
  const cancelado = useRef(false);

  const rangoError = validarRango(rango);

  const cargar = useCallback(async () => {
    try {
      const s = await getArcaStatus();
      setStatus(s);
      setError(null);
      return s;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  useEffect(() => {
    // Reseteado acá, no sólo en el useRef inicial: en StrictMode (dev) React
    // monta, desmonta y vuelve a montar los efectos para detectar fugas, y un
    // flag que sólo arranca en false en el primer render queda en `true` para
    // siempre después del primer ciclo simulado — y `loading` no baja nunca.
    cancelado.current = false;
    (async () => {
      setLoading(true);
      await cargar();
      if (!cancelado.current) setLoading(false);
    })();
    return () => { cancelado.current = true; };
  }, [cargar]);

  const iniciarPolling = useCallback((idPrevio) => {
    const inicio = Date.now();

    const paso = async () => {
      if (cancelado.current) return;
      const s = await cargar();
      const nuevoId = s?.last_run?.id ?? null;

      if (cancelado.current) return;

      if (s && nuevoId !== idPrevio && s.last_run?.status !== 'running') {
        setDispatchState(null); // apareció una corrida nueva y ya terminó
        return;
      }
      if (Date.now() - inicio > POLL_TIMEOUT_MS) {
        setDispatchState('sin_confirmar');
        return;
      }
      setTimeout(paso, POLL_INTERVAL_MS);
    };

    setTimeout(paso, POLL_INTERVAL_MS);
  }, [cargar]);

  const handleDispatch = async () => {
    if (rangoError) return;
    setDispatching(true);
    setError(null);
    try {
      await dispatchArcaSync(rango.from && rango.to ? rango : undefined);
      setDispatchState('solicitada');
      iniciarPolling(status?.last_run?.id ?? null);
    } catch (err) {
      setError(err.message);
    } finally {
      setDispatching(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-5">
        <p className="text-sm text-gray-500">Cargando estado de la sincronización…</p>
      </Card>
    );
  }

  const lastRun = status?.last_run || null;

  // Si el worker muere sin cerrar su fila, queda `running` para siempre y el panel no
  // puede mostrar "en curso" indefinidamente ni dejar el botón bloqueado para
  // siempre. Ni el backfill más largo debería tardar más de dos horas.
  const runningAbandonado = Boolean(
    lastRun?.status === 'running' && horasDesde(lastRun.created_at) > RUNNING_ABANDONADO_HORAS
  );
  const enCurso = (dispatchState === 'solicitada' || lastRun?.status === 'running') && !runningAbandonado;
  const corridaVieja = Boolean(
    lastRun && lastRun.status !== 'running' && diasDesde(lastRun.created_at) > CORRIDA_VIEJA_DIAS
  );
  const totalComprobantes = lastRun ? (lastRun.emitidos_count || 0) + (lastRun.recibidos_count || 0) : 0;
  const ceroSospechoso = lastRun?.status === 'ok' && totalComprobantes === 0;
  const historial = (status?.runs || []).slice(0, 5);

  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold text-gray-100 mb-4">Comprobantes AFIP</h2>

      <div aria-live="polite">
        {!lastRun ? (
          <p className="text-gray-500">Todavía no se sincronizó ningún comprobante.</p>
        ) : enCurso ? (
          <div className="flex items-center gap-2">
            <StatusChip status="running" />
            <span className="text-sm text-gray-400">puede tardar unos minutos</span>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <StatusChip status={runningAbandonado ? 'error' : lastRun.status} />
              <span className="text-sm text-gray-400 tabular-nums">{timeAgo(lastRun.created_at)}</span>
              <span className="text-xs text-gray-500 tabular-nums">{formatRunTime(lastRun.created_at)}</span>
            </div>
            {lastRun.status === 'error' && lastRun.error && (
              <p role="alert" className="text-sm mt-2" style={{ color: STATUS_COLORS.critical }}>
                {lastRun.error}
              </p>
            )}
            {runningAbandonado && (
              <p role="alert" className="text-sm mt-2" style={{ color: STATUS_COLORS.critical }}>
                Quedó marcada "en curso" hace {Math.floor(horasDesde(lastRun.created_at))} h sin
                cerrarse — probablemente el worker se cortó antes de terminar. Podés intentar
                sincronizar de nuevo.
              </p>
            )}
          </div>
        )}

        {dispatchState === 'sin_confirmar' && (
          <p role="status" className="text-xs mt-2" style={{ color: STATUS_COLORS.warning }}>
            La corrida fue solicitada pero todavía no se confirmó. Puede seguir corriendo — probá
            revisar en unos minutos.
          </p>
        )}
      </div>

      {lastRun && !enCurso && lastRun.status === 'ok' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4">
          <div>
            <div className="text-xs text-gray-400">Emitidos</div>
            <div className="text-xl text-gray-100 tabular-nums">{lastRun.emitidos_count}</div>
          </div>
          <div>
            <div className="text-xs text-gray-400">Recibidos</div>
            <div className="text-xl text-gray-100 tabular-nums">{lastRun.recibidos_count}</div>
          </div>
          <div>
            <div className="text-xs text-gray-400">Total</div>
            <div className="text-xl text-gray-100 tabular-nums">{money(lastRun.total_amount)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-400">Rango</div>
            <div className="text-sm text-gray-200 tabular-nums">
              {lastRun.range_start === lastRun.range_end
                ? lastRun.range_start
                : `${lastRun.range_start} → ${lastRun.range_end}`}
            </div>
          </div>
        </div>
      )}

      {corridaVieja && (
        <p role="status" className="text-xs mt-3" style={{ color: STATUS_COLORS.warning }}>
          ⚠ Última corrida hace {Math.floor(diasDesde(lastRun.created_at))} días — se esperaba una
          por semana. Puede ser que el workflow programado se haya apagado.
        </p>
      )}

      {ceroSospechoso && (
        <p role="status" className="text-xs mt-3" style={{ color: STATUS_COLORS.warning }}>
          ⚠ Esta corrida no trajo ningún comprobante. Puede ser que no hubo actividad fiscal, o que
          el scraping se haya roto.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm mt-3" style={{ color: STATUS_COLORS.critical }}>
          {error}
        </p>
      )}

      <div className="mt-5 pt-4 border-t border-gray-700">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-36">
              <FormField
                id="arca-dispatch-desde" label="Desde (opcional)" type="date"
                value={rango.from} onChange={(e) => setRango((r) => ({ ...r, from: e.target.value }))}
                disabled={dispatching || enCurso}
              />
            </div>
            <div className="w-36">
              <FormField
                id="arca-dispatch-hasta" label="Hasta" type="date"
                value={rango.to} onChange={(e) => setRango((r) => ({ ...r, to: e.target.value }))}
                disabled={dispatching || enCurso}
              />
            </div>
            {(rango.from || rango.to) && (
              <button
                type="button"
                onClick={() => setRango(RANGO_VACIO)}
                disabled={dispatching || enCurso}
                className="text-xs text-gray-400 hover:text-gray-200 underline pb-2"
              >
                Limpiar
              </button>
            )}
          </div>
          <Button onClick={handleDispatch} disabled={dispatching || enCurso || Boolean(rangoError)}>
            {enCurso ? 'Corrida en curso…' : rango.from && rango.to ? 'Sincronizar rango' : 'Sincronizar ahora'}
          </Button>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Sin fechas, se sincroniza la ventana semanal normal. Con fechas, hasta {RANGO_MAX_DIAS} días
          de diferencia (lo máximo que el portal de ARCA acepta por consulta).
        </p>
        {rangoError && (
          <p role="alert" className="text-xs mt-1" style={{ color: STATUS_COLORS.critical }}>
            {rangoError}
          </p>
        )}
      </div>

      {historial.length > 0 && (
        <div className="mt-6 pt-5 border-t border-gray-700">
          <h3 className="text-sm font-semibold text-gray-200 mb-3">Historial</h3>
          <div className="space-y-3">
            {historial.map((run) => (
              <div
                key={run.id}
                className="flex items-start justify-between gap-4 pb-3 border-b border-gray-700/50 last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusChip status={run.status} />
                    <span className="text-xs text-gray-500">
                      {run.trigger_src === 'cron' ? 'automática' : 'manual'}
                    </span>
                  </div>
                  <div className="text-xs text-gray-400 mt-1 tabular-nums">
                    {run.range_start === run.range_end
                      ? run.range_start
                      : `${run.range_start} → ${run.range_end}`}
                  </div>
                  <div className="text-xs text-gray-600 mt-0.5">{formatRunTime(run.created_at)}</div>
                  {run.error && (
                    <div className="text-xs mt-1" style={{ color: STATUS_COLORS.critical }}>
                      {run.error}
                    </div>
                  )}
                </div>
                <div className="text-right flex-shrink-0 text-sm text-gray-300 tabular-nums">
                  {(run.emitidos_count || 0) + (run.recibidos_count || 0)} comprobantes
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
