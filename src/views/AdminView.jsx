import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import UserManagement from '../components/admin/UserManagement';
import BackupsView from './BackupsView';

/**
 * Sección de administración: una sola entrada en la barra ("Admin") y las
 * herramientas como pestañas adentro. Cada pestaña es una ruta propia
 * (/admin/users, /admin/backups) para que se pueda linkear y recargar.
 */
const TABS = [
  { path: '/admin/users', label: 'Usuarios', element: <UserManagement /> },
  { path: '/admin/backups', label: 'Copias de seguridad', element: <BackupsView /> },
];

export default function AdminView() {
  const { pathname } = useLocation();
  const active = TABS.find((t) => pathname.startsWith(t.path)) || TABS[0];

  return (
    <div className="max-w-7xl mx-auto">
      <nav aria-label="Secciones de administración" className="mb-6 border-b border-gray-700">
        <ul className="flex gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const isActive = tab === active;
            return (
              <li key={tab.path} className="shrink-0">
                <Link
                  to={tab.path}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-block px-4 py-2.5 text-sm font-medium border-b-2 -mb-px rounded-t transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                    isActive
                      ? 'border-purple-500 text-white'
                      : 'border-transparent text-gray-400 hover:text-white hover:border-gray-500'
                  }`}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {active.element}
    </div>
  );
}
