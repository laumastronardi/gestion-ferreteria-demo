import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { ErrorMessage } from '../components/ui/Layout';
import ComprobantesFilters, { FILTROS_VACIOS } from '../components/arca/ComprobantesFilters';
import ComprobantesTable from '../components/arca/ComprobantesTable';
import ComprobantesTotales from '../components/arca/ComprobantesTotales';
import { getComprobantes, getComprobantesTotales } from '../services/api/arcaApi';

const PAGE_SIZE = 25;

/**
 * Vista de comprobantes de AFIP: listado filtrable. El estado de la
 * sincronización y el disparo manual viven en su propia vista (ArcaSyncView,
 * /arca-sync) — "¿está este comprobante?" no necesita cargar también
 * "¿está al día la sincronización?".
 */
export default function ArcaComprobantesView() {
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);
  const [sort, setSort] = useState({ sortBy: 'fecha', sortDir: 'desc' });
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totales, setTotales] = useState(null);
  const [totalesLoading, setTotalesLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const resultado = await getComprobantes({ ...filtros, ...sort, page, pageSize: PAGE_SIZE });
      setRows(resultado.rows);
      setTotal(resultado.total);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filtros, sort, page]);

  useEffect(() => { cargar(); }, [cargar]);

  // Los totales son del filtro completo, no de la página visible: no dependen
  // de `page` ni de `sort`, así que no hace falta repetirlos al paginar/ordenar.
  useEffect(() => {
    let cancelado = false;
    setTotalesLoading(true);
    getComprobantesTotales(filtros)
      .then((r) => { if (!cancelado) setTotales(r); })
      .catch(() => { if (!cancelado) setTotales(null); })
      .finally(() => { if (!cancelado) setTotalesLoading(false); });
    return () => { cancelado = true; };
  }, [filtros]);

  // Cambiar un filtro vuelve siempre a la página 1: una página 3 de un filtro
  // anterior no tiene sentido para el nuevo resultado.
  const handleFiltrosChange = (nuevos) => {
    setFiltros(nuevos);
    setPage(1);
  };

  // Clickear la columna ya activa invierte el sentido; clickear otra la activa
  // descendente (fecha/importe más altos primero, el orden que más se usa).
  const handleSortChange = (sortBy) => {
    setSort((actual) => ({
      sortBy,
      sortDir: actual.sortBy === sortBy && actual.sortDir === 'desc' ? 'asc' : 'desc',
    }));
    setPage(1);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-100">Comprobantes AFIP</h1>
          <p className="text-gray-400 mt-1">
            Comprobantes emitidos y recibidos, sincronizados automáticamente desde "Mis
            Comprobantes" del portal de ARCA.
          </p>
        </div>

        <Link
          to="/arca-sync"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-gray-600 text-gray-300 hover:bg-gray-700 transition-colors text-sm whitespace-nowrap"
        >
          <ArrowPathIcon className="w-4 h-4" />
          Sincronización
        </Link>
      </div>

      <ComprobantesFilters value={filtros} onChange={handleFiltrosChange} />

      <ComprobantesTotales totales={totales} loading={totalesLoading} />

      {error && <ErrorMessage message={error} />}

      <ComprobantesTable
        rows={rows}
        loading={loading}
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        sortBy={sort.sortBy}
        sortDir={sort.sortDir}
        onSortChange={handleSortChange}
      />
    </div>
  );
}
