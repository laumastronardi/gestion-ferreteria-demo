import React from 'react';
import { Card } from '../ui/Layout';
import { Button } from '../ui/Button';
import { tipoComprobanteLabel as tipoLabel, importeConSigno } from '../../constants/arcaTipoComprobante';

const money = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(n || 0);

/** CUIT con guiones si son 11 dígitos; cualquier otro documento se muestra tal cual. */
function formatDoc(doc) {
  const d = String(doc || '').replace(/\D/g, '');
  return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : (doc || '—');
}

function numeroLabel(c) {
  const pad = (n) => String(n).padStart(8, '0');
  return c.numero_desde === c.numero_hasta
    ? pad(c.numero_desde)
    : `${pad(c.numero_desde)}-${pad(c.numero_hasta)}`;
}

/** Flecha única: rotada 180° "emitido" (saliente) es exactamente "recibido" (entrante). */
function IconArrow({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  );
}

function IconChevronDown({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function IconChevron({ dir = 'left', className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={dir === 'left' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
    </svg>
  );
}

/** Única diferencia visual entre emitido/recibido: el sentido de la flecha, no un color nuevo. */
function Direccion({ direccion }) {
  const saliente = direccion === 'emitido';
  return (
    <span className="inline-flex items-center gap-1 text-gray-400">
      <IconArrow className={saliente ? '' : 'rotate-180'} />
      {saliente ? 'Emi' : 'Rec'}
    </span>
  );
}

/** CAE ausente: hallazgo real de producción (contrapartes no electrónicas) — se marca, no se oculta. */
function Cae({ valor }) {
  return valor
    ? <span className="text-gray-500">{valor}</span>
    : <span className="text-red-400">Sin CAE</span>;
}

/** Encabezado clickeable: ordena por esa columna, invirtiendo el sentido si ya era la activa. */
function ThSort({ children, sortKey, sortBy, sortDir, onSortChange, align = 'left' }) {
  const activo = sortBy === sortKey;
  return (
    <th
      scope="col"
      className={`font-medium py-2 pr-4 ${align === 'right' ? 'text-right' : 'text-left'}`}
      aria-sort={activo ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSortChange(sortKey)}
        className={
          'inline-flex items-center gap-1 rounded transition-colors active:scale-95 ' +
          'hover:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ' +
          (align === 'right' ? 'flex-row-reverse' : '')
        }
      >
        {children}
        <IconChevronDown className={
          `transition-transform ${activo ? 'text-brand-400' : 'text-gray-600'} ${activo && sortDir === 'asc' ? 'rotate-180' : ''}`
        } />
      </button>
    </th>
  );
}

const COLS = 8;

/** Carga: réplica muda de la grilla real en vez de un spinner genérico — no hay salto de layout al llegar los datos. */
function FilaEsqueleto({ delay }) {
  const bar = (w) => <div className={`h-3 rounded bg-gray-700/60 animate-pulse ${w}`} style={{ animationDelay: delay }} />;
  return (
    <tr className="border-b border-gray-800">
      <td className="py-2.5 pr-4">{bar('w-16')}</td>
      <td className="py-2.5 pr-4">{bar('w-24')}</td>
      <td className="py-2.5 pr-4">{bar('w-10 ml-auto')}</td>
      <td className="py-2.5 pr-4">{bar('w-16 ml-auto')}</td>
      <td className="py-2.5 pr-4">{bar('w-28')}</td>
      <td className="py-2.5 pr-4">{bar('w-20 ml-auto')}</td>
      <td className="py-2.5 pr-4">{bar('w-16')}</td>
      <td className="py-2.5">{bar('w-12')}</td>
    </tr>
  );
}

/** Vacío: explica qué pasó y qué hacer, en vez de una línea muda. */
function EstadoVacio({ sinSincronizar }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5"
        strokeLinecap="round" strokeLinejoin="round" className="text-gray-600" aria-hidden="true">
        <path d="M3 9 4.5 4h15L21 9M3 9v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9M3 9h18M9 13h6" />
      </svg>
      <p className="text-gray-400">
        {sinSincronizar ? 'Todavía no hay comprobantes sincronizados.' : 'Ningún comprobante coincide con los filtros.'}
      </p>
      <p className="text-xs text-gray-600 max-w-sm">
        {sinSincronizar
          ? 'Usá "Sincronizar ahora" en el panel de arriba para traer los comprobantes de ARCA.'
          : 'Probá ampliar el rango de fechas o limpiar algún filtro.'}
      </p>
    </div>
  );
}

/**
 * `<table>` nativa con `<caption>` y `<th scope="col">` — no `role="grid"` ni
 * `div`s simulando una tabla. Colapsa a
 * tarjetas en viewport angosto: una tabla de 8 columnas no se lee en mobile.
 */
export default function ComprobantesTable({
  rows, loading, total, page, pageSize, onPageChange, sortBy, sortDir, onSortChange,
}) {
  const totalPages = Math.max(Math.ceil((total || 0) / (pageSize || 1)), 1);
  const sortProps = { sortBy, sortDir, onSortChange };

  return (
    <Card className="p-5">
      {/* Entrada escalonada de filas, sólo si el visitante no pidió menos movimiento. */}
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          @keyframes arcaRowIn { from { opacity: 0; transform: translateY(2px); } to { opacity: 1; transform: translateY(0); } }
          .arca-row-in { animation: arcaRowIn 240ms ease-out backwards; }
        }
      `}</style>

      {loading ? (
        <div className="hidden sm:block overflow-x-auto">
          <table className="min-w-full text-sm">
            <tbody>
              {Array.from({ length: 8 }, (_, i) => <FilaEsqueleto key={i} delay={`${i * 40}ms`} />)}
            </tbody>
          </table>
        </div>
      ) : !rows.length ? (
        <EstadoVacio sinSincronizar={total === 0 && page === 1} />
      ) : (
        <>
          {/* Tabla: visible desde sm hacia arriba */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="min-w-full text-sm">
              <caption className="sr-only">Comprobantes de AFIP</caption>
              <thead>
                <tr className="text-xs uppercase tracking-wider text-gray-400 border-b border-gray-700">
                  <ThSort sortKey="fecha" {...sortProps}>Fecha</ThSort>
                  <ThSort sortKey="tipo" {...sortProps}>Tipo</ThSort>
                  <ThSort sortKey="punto_venta" align="right" {...sortProps}>P. Vta.</ThSort>
                  <ThSort sortKey="numero" align="right" {...sortProps}>Número</ThSort>
                  <ThSort sortKey="doc" {...sortProps}>CUIT</ThSort>
                  <ThSort sortKey="importe" align="right" {...sortProps}>Importe</ThSort>
                  <ThSort sortKey="cae" {...sortProps}>CAE</ThSort>
                  <ThSort sortKey="direccion" {...sortProps}>Dirección</ThSort>
                </tr>
              </thead>
              <tbody>
                {rows.map((c, i) => (
                  <tr
                    key={c.id}
                    className="arca-row-in border-b border-gray-800 transition-colors hover:bg-gray-800/40"
                    style={{ animationDelay: `${Math.min(i, COLS * 3) * 20}ms` }}
                  >
                    <td className="py-1.5 pr-4 text-gray-300 tabular-nums">{c.fecha_emision}</td>
                    <td className="py-1.5 pr-4 text-gray-300">{tipoLabel(c.tipo_comprobante)}</td>
                    <td className="py-1.5 pr-4 text-right text-gray-400 tabular-nums">
                      {String(c.punto_venta).padStart(4, '0')}
                    </td>
                    <td className="py-1.5 pr-4 text-right text-gray-400 tabular-nums">{numeroLabel(c)}</td>
                    <td className="py-1.5 pr-4 text-gray-400 tabular-nums">
                      {formatDoc(c.nro_doc_contraparte)}
                      {c.denominacion_contraparte && (
                        <div className="text-xs text-gray-600">{c.denominacion_contraparte}</div>
                      )}
                    </td>
                    <td className="py-1.5 pr-4 text-right text-gray-100 tabular-nums">{money(importeConSigno(c.tipo_comprobante, c.imp_total))}</td>
                    <td className="py-1.5 pr-4 tabular-nums text-xs"><Cae valor={c.cae} /></td>
                    <td className="py-1.5"><Direccion direccion={c.direccion} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas: viewport angosto */}
          <div className="sm:hidden space-y-3">
            {rows.map((c) => (
              <div key={c.id} className="border border-gray-700 rounded-lg p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-gray-200">
                    {c.fecha_emision} · {tipoLabel(c.tipo_comprobante)}
                  </div>
                  <Direccion direccion={c.direccion} />
                </div>
                <div className="text-lg text-gray-100 tabular-nums mt-1">{money(importeConSigno(c.tipo_comprobante, c.imp_total))}</div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 mt-2 text-xs">
                  <dt className="text-gray-500">P. Vta. / Número</dt>
                  <dd className="text-gray-300 text-right tabular-nums">
                    {String(c.punto_venta).padStart(4, '0')}-{numeroLabel(c)}
                  </dd>
                  <dt className="text-gray-500">CUIT</dt>
                  <dd className="text-gray-300 text-right tabular-nums">{formatDoc(c.nro_doc_contraparte)}</dd>
                  <dt className="text-gray-500">CAE</dt>
                  <dd className="text-right tabular-nums"><Cae valor={c.cae} /></dd>
                </dl>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between mt-5 pt-4 border-t border-gray-700">
            <span className="text-xs text-gray-500 tabular-nums">{total} comprobante{total === 1 ? '' : 's'}</span>
            {totalPages > 1 && (
              <nav className="flex items-center gap-1" aria-label="Paginación de comprobantes">
                <Button
                  variant="outline" size="sm" className="active:scale-95"
                  onClick={() => onPageChange(page - 1)}
                  disabled={page <= 1}
                  aria-label="Página anterior"
                >
                  <IconChevron dir="left" />
                </Button>
                <span className="text-xs text-gray-400 px-2 tabular-nums">{page} / {totalPages}</span>
                <Button
                  variant="outline" size="sm" className="active:scale-95"
                  onClick={() => onPageChange(page + 1)}
                  disabled={page >= totalPages}
                  aria-label="Página siguiente"
                >
                  <IconChevron dir="right" />
                </Button>
              </nav>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
