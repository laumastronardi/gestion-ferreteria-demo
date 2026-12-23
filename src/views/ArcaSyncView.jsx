import React from 'react';
import { Link } from 'react-router-dom';
import { Square3Stack3DIcon } from '@heroicons/react/24/outline';
import { USE_LOCAL } from '../api/client';
import SyncStatusPanel from '../components/arca/SyncStatusPanel';

/**
 * Vista separada de la sincronización: "¿está al día?" no necesita compartir
 * pantalla con el listado completo — ver ArcaComprobantesView.
 */
export default function ArcaSyncView() {
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-100">Sincronización AFIP</h1>
          <p className="text-gray-400 mt-1">
            Estado de la sincronización automática de comprobantes desde "Mis Comprobantes" del
            portal de ARCA, y disparo manual de una corrida.
          </p>
          {USE_LOCAL && (
            <p className="mt-2 text-sm text-amber-300">
              En la demo no se conecta con ARCA: los comprobantes se arman con las ventas y las facturas cargadas.
            </p>
          )}
        </div>

        <Link
          to="/comprobantes"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-gray-600 text-gray-300 hover:bg-gray-700 transition-colors text-sm whitespace-nowrap"
        >
          <Square3Stack3DIcon className="w-4 h-4" />
          Ver comprobantes
        </Link>
      </div>

      <SyncStatusPanel />
    </div>
  );
}
