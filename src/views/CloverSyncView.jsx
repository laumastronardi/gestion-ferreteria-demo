import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { USE_LOCAL } from '../api/client';
import { syncClover, getCloverStatus, getCloverTenders } from '../services/api/cloverApi';
import { getCurrentDateString, addDays, getFirstDayOfMonth, formatRunTime, timeAgo } from '../utils/dateTime';
import DayComposition from '../components/clover/DayComposition';
import BucketTable from '../components/clover/BucketTable';
import { RunHistory, TenderList, StatusChip } from '../components/clover/SyncMeta';
import { STATUS_COLORS } from '../components/clover/paymentColors';

const money = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n || 0);

/** Compacta montos grandes para las tarjetas de KPI: $4,5 M en vez de $4.515.148 */
const moneyCompact = (n) => {
  const v = Math.abs(n || 0);
  if (v >= 1e6) return `$${(n / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`;
  if (v >= 1e3) return `$${(n / 1e3).toLocaleString('es-AR', { maximumFractionDigits: 0 })} K`;
  return money(n);
};

/** Presets de rango: lo que se pide el 95% de las veces, a un clic. */
function buildPresets() {
  const hoy = getCurrentDateString();
  const ayer = addDays(hoy, -1);
  return [
    { id: 'hoy', label: 'Hoy', startDate: hoy, endDate: hoy },
    { id: 'ayer', label: 'Ayer', startDate: ayer, endDate: ayer },
    { id: 'semana', label: 'Últimos 7 días', startDate: addDays(hoy, -6), endDate: hoy },
    { id: 'mes', label: 'Este mes', startDate: getFirstDayOfMonth(), endDate: hoy },
  ];
}

function Kpi({ label, value, detail, accent }) {
  return (
    <div className="bg-gray-800 rounded-lg p-4">
      <div className="text-xs text-gray-400">{label}</div>
      <div
        className="text-2xl font-semibold mt-1 text-gray-100"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
      {detail && <div className="text-xs text-gray-500 mt-1">{detail}</div>}
    </div>
  );
}

/** Aviso con ícono + título: el color acompaña, nunca carga solo el significado. */
function Alert({ tone, title, children }) {
  const color = tone === 'critical' ? STATUS_COLORS.critical : STATUS_COLORS.warning;
  const icon = tone === 'critical' ? '✕' : '⚠';
  return (
    <div
      className="rounded-lg p-4 border"
      style={{ backgroundColor: `${color}14`, borderColor: `${color}4d` }}
    >
      <div className="flex items-start gap-3">
        <span style={{ color }} aria-hidden="true">{icon}</span>
        <div className="min-w-0 text-sm">
          <div className="font-medium" style={{ color }}>{title}</div>
          <div className="text-gray-300 mt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

export default function CloverSyncView() {
  const presets = useMemo(buildPresets, []);
  const [preset, setPreset] = useState('hoy');
  const [custom, setCustom] = useState({ startDate: '', endDate: '' });
  const [status, setStatus] = useState(null);
  const [tenders, setTenders] = useState(null);
  const [running, setRunning] = useState(null);   // 'dry' | 'real' | null
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('chart');      // 'chart' | 'table'

  const floor = status?.sync_start_date || null;

  // Los presets se recortan al piso en vez de quedar deshabilitados: pedir
  // "últimos 7 días" cuando el corte fue hace 3 debe traer esos 3, no fallar.
  // El rango escrito a mano sí se bloquea, para que quede claro que no se puede.
  const range = useMemo(() => {
    if (preset === 'custom') return custom;
    const p = presets.find((x) => x.id === preset);
    if (!p) return null;
    return floor && p.startDate < floor ? { ...p, startDate: floor } : p;
  }, [preset, custom, presets, floor]);

  const rangeReady = Boolean(range?.startDate && range?.endDate && range.startDate <= range.endDate);

  const loadMeta = useCallback(async () => {
    const [s, t] = await Promise.allSettled([getCloverStatus(), getCloverTenders()]);
    if (s.status === 'fulfilled') setStatus(s.value);
    if (t.status === 'fulfilled') setTenders(t.value);
    if (s.status === 'rejected') setError(s.reason.message);
  }, []);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  // Un resultado de otro rango induce a error: los totales en pantalla dejarían de
  // corresponder al período elegido. Se descarta apenas cambia la selección.
  useEffect(() => {
    setResult(null);
    setError(null);
  }, [range?.startDate, range?.endDate]);

  /**
   * @param {boolean} dryRun
   * @param {{startDate: string, endDate: string}} [target] rango explícito. Guardar
   *   lo usa para escribir exactamente lo que se mostró, y no lo que diga el
   *   selector en ese momento.
   */
  const run = async (dryRun, target) => {
    const r = target || range;
    setRunning(dryRun ? 'dry' : 'real');
    setError(null);
    try {
      const res = await syncClover({ startDate: r.startDate, endDate: r.endDate, dryRun });
      setResult(res);
      await loadMeta();
    } catch (err) {
      setError(err.message);
      setResult(null);
    } finally {
      setRunning(null);
    }
  };

  const lastOk = status?.runs?.find((r) => r.status === 'ok');
  // Sólo aplica al rango escrito a mano: los presets ya vienen recortados arriba.
  const beforeFloor = Boolean(
    floor && preset === 'custom' && custom.startDate && custom.startDate < floor
  );
  const posnets = status?.posnets || [];
  const variosPosnets = posnets.length > 1;
  const unknownTenders = tenders?.unknown_enabled || [];
  const overlap = result?.manual_overlap || [];
  const diasConVentas = result ? new Set(result.buckets.map((b) => b.date)).size : 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Encabezado */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-100">Sincronización con Clover</h1>
          <p className="text-gray-400 mt-1">
            Las ventas con tarjeta y QR se importan de Clover todas las mañanas
            {variosPosnets && ', sumando lo de todos los posnets'}.
            El efectivo se sigue cargando a mano.
          </p>
          {USE_LOCAL && <p className="mt-2 text-sm text-amber-300">En la demo las ventas de la terminal son simuladas.</p>}
        </div>
        {status && (
          <div className="text-right text-xs text-gray-500">
            <div className="flex items-center justify-end gap-2">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: STATUS_COLORS.good }} />
              <span className="text-gray-300">
                {/* "configurados": esto lee la configuración, no consulta a Clover */}
                {variosPosnets ? `${posnets.length} posnets configurados` : 'Posnet configurado'}
              </span>
            </div>
            {posnets.map((p) => (
              <div key={p.posnet} className="mt-1 tabular-nums">
                {variosPosnets && `${p.label} · `}{p.merchant_id}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Última corrida */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-gray-400">Última sincronización</div>
            {lastOk ? (
              <>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-lg text-gray-100">{timeAgo(lastOk.created_at)}</span>
                  <span className="text-sm text-gray-500 tabular-nums">
                    {formatRunTime(lastOk.created_at)}
                  </span>
                </div>
                <div className="text-sm text-gray-400 mt-0.5 tabular-nums">
                  {lastOk.range_start === lastOk.range_end
                    ? lastOk.range_start
                    : `${lastOk.range_start} → ${lastOk.range_end}`}
                  {' · '}{lastOk.buckets_count} totales · {money(lastOk.total_amount)}
                </div>
              </>
            ) : (
              <div className="text-lg text-gray-500 mt-1">Sin corridas todavía</div>
            )}
          </div>
          <div className="text-right text-sm">
            <div className="text-xs text-gray-400">Próxima automática</div>
            <div className="text-gray-200 mt-1">Mañana 06:00</div>
            <div className="text-xs text-gray-500">desde el {status?.sync_start_date || '—'}</div>
          </div>
        </div>
      </Card>

      {/* Fila de controles: una sola, arriba de todo lo que condiciona */}
      <Card className="p-5">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <div>
            <div className="text-xs text-gray-400 mb-2">Período</div>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPreset(p.id)}
                  className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                    preset === p.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => setPreset('custom')}
                className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                  preset === 'custom'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                Personalizado
              </button>
            </div>
          </div>

          {preset === 'custom' && (
            <div className="flex items-end gap-3">
              <label className="text-xs text-gray-400">
                Desde
                <input
                  type="date"
                  value={custom.startDate}
                  min={floor || undefined}
                  onChange={(e) => setCustom((c) => ({ ...c, startDate: e.target.value }))}
                  className="block mt-1 px-2 py-1.5 text-sm bg-gray-700 border border-gray-600 rounded text-gray-100"
                />
              </label>
              <label className="text-xs text-gray-400">
                Hasta
                <input
                  type="date"
                  value={custom.endDate}
                  min={custom.startDate || floor || undefined}
                  onChange={(e) => setCustom((c) => ({ ...c, endDate: e.target.value }))}
                  className="block mt-1 px-2 py-1.5 text-sm bg-gray-700 border border-gray-600 rounded text-gray-100"
                />
              </label>
            </div>
          )}

          {/* Un solo botón acá. Guardar aparece recién al pie del resultado, para
              que nunca se escriba sin haber visto antes qué se va a escribir. */}
          <div className="ml-auto">
            <Button
              onClick={() => run(true)}
              disabled={!!running || !rangeReady || beforeFloor}
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {running === 'dry' ? 'Consultando…' : '🔍 Consultar Clover'}
            </Button>
          </div>
        </div>

        {beforeFloor ? (
          <p className="text-xs mt-3" style={{ color: STATUS_COLORS.warning }}>
            ⚠ No se puede sincronizar antes del {floor}. Esos días ya tienen la tarjeta y
            el QR cargados a mano, y traerlos de Clover los duplicaría.
          </p>
        ) : rangeReady && (
          <p className="text-xs text-gray-500 mt-3">
            {range.startDate === range.endDate
              ? `Se va a consultar el ${range.startDate}.`
              : `Se va a consultar del ${range.startDate} al ${range.endDate}.`}
            {' '}Primero ves los totales; guardarlos es un paso aparte.
            {floor && ` Clover es la fuente desde el ${floor}.`}
          </p>
        )}
      </Card>

      {error && <Alert tone="critical" title="No se pudo completar">{error}</Alert>}

      {unknownTenders.length > 0 && (
        <Alert tone="warning" title="Hay un medio de pago nuevo en Clover">
          {unknownTenders.map((t) => (variosPosnets ? `${t.label} (Posnet ${t.posnet})` : t.label)).join(', ')}
          {' '}— sus ventas se están cargando como “Otros” hasta que se agregue al mapeo.
        </Alert>
      )}

      {overlap.length > 0 && (
        <Alert tone="warning" title="Ese período ya tiene ventas cargadas a mano">
          Hay {overlap.length} combinaciones de tarjeta/QR cargadas manualmente
          ({money(overlap.reduce((a, o) => a + o.amount, 0))}). Si sincronizás,
          esas ventas quedan contadas dos veces: borrá las manuales primero.
        </Alert>
      )}

      {/* Resultado */}
      {result && (
        <>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-gray-100">
              {result.range_start === result.range_end
                ? result.range_start
                : `${result.range_start} → ${result.range_end}`}
            </h2>
            <StatusChip status={result.status} />
            {result.status === 'dry_run' && (
              <span className="text-xs" style={{ color: STATUS_COLORS.warning }}>
                todavía no se guardó
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Kpi
              label="Monto total"
              value={moneyCompact(result.total_amount)}
              detail={money(result.total_amount)}
            />
            <Kpi
              label="Pagos leídos"
              value={result.payments_count.toLocaleString('es-AR')}
              detail={result.stats.skipped > 0 ? `${result.stats.skipped} fallidos o anulados` : 'todos válidos'}
            />
            <Kpi
              label="Totales generados"
              value={result.buckets_count}
              detail="uno por método y día"
            />
            <Kpi
              label="Días con ventas"
              value={diasConVentas}
              detail={diasConVentas ? `${moneyCompact(result.total_amount / diasConVentas)} por día` : '—'}
            />
          </div>

          {result.buckets_count > 0 ? (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-sm font-semibold text-gray-200">Composición por día</h3>
                <div className="flex gap-1 bg-gray-900 rounded-md p-1">
                  {[['chart', 'Barras'], ['table', 'Tabla']].map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setView(id)}
                      className={`px-3 py-1 rounded text-xs transition-colors ${
                        view === id ? 'bg-gray-700 text-gray-100' : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {view === 'chart'
                ? <DayComposition buckets={result.buckets} />
                : <BucketTable buckets={result.buckets} />}

              {/* Guardar vive acá, debajo de los totales que se van a guardar.
                  Antes convivía con "Simular" arriba de todo y era facilísimo
                  irse creyendo que se había guardado cuando sólo se había mirado. */}
              <div className="mt-6 pt-5 border-t border-gray-700">
                {result.status === 'dry_run' ? (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="text-sm">
                      <div className="text-gray-200">
                        Estos {result.buckets_count} totales{' '}
                        <span className="font-medium">todavía no están guardados</span>.
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        Al guardar se cargan {money(result.total_amount)} en ventas
                        {result.range_start === result.range_end
                          ? ` del ${result.range_start}`
                          : ` del ${result.range_start} al ${result.range_end}`}.
                      </div>
                    </div>
                    <Button
                      onClick={() => run(false, {
                        startDate: result.range_start,
                        endDate: result.range_end,
                      })}
                      disabled={!!running}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {running === 'real' ? 'Guardando…' : '💾 Guardar estos totales'}
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm" style={{ color: STATUS_COLORS.good }}>
                    <span aria-hidden="true">✓</span>
                    Guardado: {result.buckets_count} totales por {money(result.total_amount)} ya
                    están en las ventas diarias.
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card className="p-8">
              <p className="text-center text-gray-500">
                No hay ventas con tarjeta ni QR en ese período.
              </p>
            </Card>
          )}
        </>
      )}

      {/* Contexto secundario. items-start para que las cards no se estiren a la
          altura de la más larga y quede una mitad vacía. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-gray-200 mb-4">
            {variosPosnets ? 'Medios de pago de los posnets' : 'Medios de pago del posnet'}
          </h3>
          <TenderList tenders={tenders?.tenders} />
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-gray-200 mb-1">Últimas sincronizaciones</h3>
          <p className="text-xs text-gray-500 mb-4">
            Sólo las que guardaron datos. Las consultas no aparecen porque no modifican nada.
          </p>
          <RunHistory runs={status?.runs?.slice(0, 5)} />
        </Card>
      </div>
    </div>
  );
}
