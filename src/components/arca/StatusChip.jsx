import React from 'react';
import { STATUS_COLORS } from '../clover/paymentColors';

/**
 * Vocabulario propio, distinto del de Clover: acá existe `running` —el
 * disparo manual es asíncrono— y no existe `dry_run`, porque no hay modo de
 * simulación en esta integración. Generalizar un chip para dos
 * vocabularios sería una abstracción prematura sobre dos casos.
 */
const STATUS_META = {
  ok:      { label: 'Sincronizada',       color: STATUS_COLORS.good,     icon: '✓' },
  error:   { label: 'Error',              color: STATUS_COLORS.critical, icon: '✕' },
  running: { label: 'Corrida solicitada', color: STATUS_COLORS.warning,  icon: '⟳' },
};

/** Siempre lleva ícono y texto: el color nunca es el único portador del significado. */
export function StatusChip({ status }) {
  const meta = STATUS_META[status] || { label: 'Desconocido', color: '#898781', icon: '•' };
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
