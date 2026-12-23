import React, { useMemo, useState } from 'react';
import { PencilSquareIcon, ListBulletIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';
import { LoadingSpinner, ErrorMessage } from '../ui/Layout';
import { inputClass } from './fields';
import { paymentConditionLabel, formatMoney } from './format';

const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** balances: Map customer_id -> { receivable, overdue } del resumen. onViewOperations(c): sus operaciones con saldo. */
export default function CustomersTable({ customers, balances, loading, error, onRetry, onNew, onEdit, onViewOperations }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = normalize(search.trim());
    if (!q) return customers;
    return customers.filter((c) => normalize(c.name).includes(q) || String(c.code || '') === q);
  }, [customers, search]);

  if (loading) {
    return (
      <div className="flex justify-center py-10" role="status">
        <LoadingSpinner />
        <span className="sr-only">Cargando clientes…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        <ErrorMessage message={error} />
        <Button variant="outline" size="sm" onClick={onRetry}>Reintentar</Button>
      </div>
    );
  }

  if (customers.length === 0) {
    return (
      <div className="text-center py-10 space-y-3">
        <p className="text-gray-300">Todavía no hay clientes cargados.</p>
        <Button onClick={onNew}>+ Nuevo cliente</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="max-w-sm">
        <label htmlFor="customers-search" className="block text-sm font-semibold mb-1">Buscar por nombre</label>
        <input
          id="customers-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={inputClass}
          placeholder="Nombre del cliente"
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Clientes</caption>
          <thead>
            <tr className="text-left text-gray-300 border-b border-gray-700">
              <th scope="col" className="py-2 pr-4">Nombre</th>
              <th scope="col" className="py-2 pr-4">Condición</th>
              <th scope="col" className="py-2 pr-4 text-right">Saldo</th>
              <th scope="col" className="py-2 pr-4">Teléfono</th>
              <th scope="col" className="py-2 pr-4">Email</th>
              <th scope="col" className="py-2"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => {
              const b = balances?.get(c.id);
              const owes = b?.receivable.count > 0;
              return (
              <tr key={c.id} className="border-b border-gray-700/60 align-top">
                <td className="py-2 pr-4 font-medium">
                  {c.name}
                  {c.code && <span className="ml-2 text-xs font-normal text-gray-400">Cód. {c.code}</span>}
                </td>
                <td className="py-2 pr-4">{paymentConditionLabel(c)}</td>
                <td className="py-2 pr-4 text-right whitespace-nowrap">
                  {owes ? (
                    <>
                      <span className="font-medium">{formatMoney(b.receivable.amount)}</span>
                      {b.overdue.count > 0 && (
                        <span className="block text-xs text-red-300 mt-1">Vencido {formatMoney(b.overdue.amount)}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-gray-400">Al día</span>
                  )}
                </td>
                <td className="py-2 pr-4">{c.phone || '—'}</td>
                <td className="py-2 pr-4 break-all">{c.email || '—'}</td>
                <td className="py-2 text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                  {owes && onViewOperations && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onViewOperations(c)}
                      aria-label={`Ver las operaciones con saldo de ${c.name}`}
                      className="inline-flex items-center gap-1 focus-visible:ring-brand-400"
                    >
                      <ListBulletIcon className="w-4 h-4" aria-hidden="true" />
                      Ver saldo
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => onEdit(c)} aria-label={`Editar cliente ${c.name}`} className="inline-flex items-center gap-1 focus-visible:ring-brand-400">
                    <PencilSquareIcon className="w-4 h-4" aria-hidden="true" />
                    Editar
                  </Button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="text-gray-400 py-4" role="status">Ningún cliente coincide con “{search}”.</p>
        )}
      </div>
    </div>
  );
}
