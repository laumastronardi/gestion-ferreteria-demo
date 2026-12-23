import React from 'react';
import { Card } from '../ui/Layout';
import { ETIQUETAS_IMPUESTO, sumaIva } from '../../utils/arcaIva';

const money = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(n || 0);

function Skeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-2">
          <div className="h-3 w-24 rounded bg-gray-700/60 animate-pulse" />
          <div className="h-7 w-36 rounded bg-gray-700/60 animate-pulse" />
          <div className="h-4 w-28 rounded bg-gray-700/60 animate-pulse" />
        </div>
      ))}
    </div>
  );
}

/** Un lado del split: cantidad + total facturado + IVA total + desglose por alícuota. */
function Bloque({ titulo, datos }) {
  if (!datos.cantidad) {
    return (
      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500">{titulo}</p>
        <p className="text-sm text-gray-600 mt-1">Sin comprobantes con este filtro.</p>
      </div>
    );
  }

  const totalIva = sumaIva(datos.impuestos);
  // Defensivo a propósito: si el backend devuelve una clave sin etiqueta
  // (ej. un campo nuevo todavía no mapeado acá), se ignora en vez de
  // mostrarse como "monto sin nombre" — ver ETIQUETAS_IMPUESTO.
  const desglose = Object.entries(datos.impuestos).filter(([campo, monto]) => monto && ETIQUETAS_IMPUESTO[campo]);

  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-gray-500">
        {titulo} · {datos.cantidad} comprobante{datos.cantidad === 1 ? '' : 's'}
      </p>
      <p className="text-2xl font-bold text-brand-400 tabular-nums mt-1">{money(datos.total)}</p>

      <div className="flex items-baseline gap-1.5 mt-3">
        <span className="text-xs text-gray-500">IVA total</span>
        <span className="text-base font-semibold text-gray-100 tabular-nums">{money(totalIva)}</span>
      </div>

      {desglose.length > 0 && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 mt-1.5">
          {desglose.map(([campo, monto]) => (
            <div key={campo} className="text-xs">
              <span className="text-gray-500">{ETIQUETAS_IMPUESTO[campo]}: </span>
              <span className="text-gray-400 tabular-nums">{money(monto)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Suma de lo que el filtro actual trae — sobre todo lo que matchea, no sólo
 * la página de 25 que muestra la tabla. Emitido y recibido van **separados**,
 * nunca sumados entre sí: uno es débito fiscal, el otro crédito fiscal. El
 * saldo de abajo es la única excepción deliberada: ahí sí importa la resta.
 */
export default function ComprobantesTotales({ totales, loading }) {
  const ivaEmitido = totales ? sumaIva(totales.emitido.impuestos) : 0;
  const ivaRecibido = totales ? sumaIva(totales.recibido.impuestos) : 0;
  const saldoIva = ivaEmitido - ivaRecibido;
  const hayDatos = totales && (totales.emitido.cantidad > 0 || totales.recibido.cantidad > 0);

  return (
    <Card className="p-5">
      {loading ? (
        <Skeleton />
      ) : !totales ? (
        <p className="text-sm text-gray-500">No se pudieron calcular los totales.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 divide-y sm:divide-y-0 sm:divide-x divide-gray-700">
            <div className="sm:pr-6">
              <Bloque titulo="Emitido" datos={totales.emitido} />
            </div>
            <div className="pt-4 sm:pt-0 sm:pl-6">
              <Bloque titulo="Recibido" datos={totales.recibido} />
            </div>
          </div>

          {hayDatos && (
            <div className="flex items-center justify-between mt-5 pt-4 border-t border-gray-700">
              <span className="text-xs uppercase tracking-wide text-gray-500">
                Saldo IVA (emitido − recibido)
              </span>
              <div className="text-right">
                <p className="text-lg font-bold text-gray-100 tabular-nums">{money(Math.abs(saldoIva))}</p>
                <p className="text-[11px] text-gray-500">
                  {saldoIva > 0
                    ? 'Débito fiscal > crédito fiscal'
                    : saldoIva < 0
                      ? 'Crédito fiscal > débito fiscal'
                      : 'Débito y crédito iguales'}
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
