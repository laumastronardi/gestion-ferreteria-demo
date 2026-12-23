import React from 'react';
import { STATUS_COLORS } from './paymentColors';
import { PAYMENT_METHOD_LABELS } from '../../services/dailySalesApi';
import { formatRunTime, timeAgo } from '../../utils/dateTime';

const money = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n || 0);

const STATUS_META = {
  ok:      { label: 'Sincronizada', color: STATUS_COLORS.good,     icon: '✓' },
  dry_run: { label: 'Simulación',   color: '#898781',              icon: '👁' },
  error:   { label: 'Error',        color: STATUS_COLORS.critical, icon: '✕' },
};

/**
 * Chip de estado. Siempre lleva ícono y texto: el color nunca es el único
 * portador del significado.
 */
export function StatusChip({ status }) {
  const meta = STATUS_META[status] || { label: status, color: '#898781', icon: '•' };
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium"
      style={{ backgroundColor: `${meta.color}1f`, color: meta.color }}
    >
      <span aria-hidden="true">{meta.icon}</span>
      {meta.label}
    </span>
  );
}

/** Historial de corridas: qué corrió, cuándo, disparado por qué. */
export function RunHistory({ runs }) {
  if (!runs?.length) {
    return <p className="text-sm text-gray-500">Todavía no se guardó ninguna sincronización.</p>;
  }

  return (
    <div className="space-y-3">
      {runs.map((run) => (
        <div key={run.id} className="flex items-start justify-between gap-4 pb-3 border-b border-gray-700/50 last:border-0 last:pb-0">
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
            <div className="text-xs text-gray-600 mt-0.5">
              {formatRunTime(run.created_at)}
            </div>
            {run.error && (
              <div className="text-xs mt-1" style={{ color: STATUS_COLORS.critical }}>
                {run.error}
              </div>
            )}
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-sm text-gray-200 tabular-nums">{money(run.total_amount)}</div>
            <div className="text-xs text-gray-500 tabular-nums">{run.buckets_count} totales</div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Medios de pago configurados en cada posnet, contrastados con el mapeo del
 * código. Es el lugar donde se ve venir un tender nuevo antes de que sus ventas
 * empiecen a caer en "Otros". Con un solo posnet se muestra como antes, sin título.
 */
export function TenderList({ tenders }) {
  if (!tenders?.length) return <p className="text-sm text-gray-500">Sin datos de Clover.</p>;

  const numeros = [...new Set(tenders.map((t) => t.posnet))];
  if (numeros.length === 1) return <PosnetTenders tenders={tenders} />;

  return (
    <div className="space-y-5">
      {numeros.map((n) => (
        <div key={n}>
          <div className="text-xs font-medium text-gray-400 mb-2">Posnet {n}</div>
          <PosnetTenders tenders={tenders.filter((t) => t.posnet === n)} />
        </div>
      ))}
    </div>
  );
}

function PosnetTenders({ tenders }) {
  const activos = tenders.filter((t) => t.enabled);
  const inactivos = tenders.length - activos.length;

  return (
    <div>
      <div className="space-y-2">
        {activos.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-3">
            <span className="text-sm text-gray-200 truncate">{t.label}</span>
            <span className="flex items-center gap-2 flex-shrink-0">
              {t.ignored ? (
                <span className="text-xs text-gray-500">no se importa</span>
              ) : t.known ? (
                <span className="text-xs text-gray-400">
                  {PAYMENT_METHOD_LABELS[t.payment_method] || t.payment_method}
                </span>
              ) : (
                <span className="text-xs font-medium" style={{ color: STATUS_COLORS.warning }}>
                  ⚠ sin mapear
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
      {inactivos > 0 && (
        <p className="text-xs text-gray-600 mt-3">
          {inactivos} medios más están deshabilitados en el posnet.
        </p>
      )}
    </div>
  );
}
