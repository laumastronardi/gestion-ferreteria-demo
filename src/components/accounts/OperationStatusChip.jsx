import React from 'react';
import { STATUS_COLORS } from '../clover/paymentColors';
import { STATUS_LABELS } from './format';

/**
 * Chip de estado de una operación. Siempre
 * lleva ícono y texto, el color nunca es el único portador del significado.
 * Colores de texto elegidos para ≥ 4.5:1 sobre el fondo oscuro de las cards.
 * La vista general con colores por cliente llega en la Etapa 3.
 */
const STATUS_META = {
  pendiente: { color: '#5b9cf0', icon: '●' },
  aprobada: { color: STATUS_COLORS.good, icon: '✓' },
  facturada: { color: '#38bdf8', icon: '▣' },
  por_vencer: { color: STATUS_COLORS.warning, icon: '◔' },
  vencida: { color: '#f87171', icon: '!' },
  pagada: { color: '#8fbf93', icon: '✔' },
};

export default function OperationStatusChip({ status }) {
  const meta = STATUS_META[status] || { color: '#a8a6a0', icon: '•' };
  const label = STATUS_LABELS[status] || 'Desconocido';
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap"
      style={{ backgroundColor: `${meta.color}26`, color: meta.color }}
    >
      <span aria-hidden="true">{meta.icon}</span>
      {label}
    </span>
  );
}
