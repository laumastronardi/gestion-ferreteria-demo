import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LoginForm from './components/auth/LoginForm';
import Navigation from './components/Navigation';
import ScreenErrorBoundary from './components/ScreenErrorBoundary';
import { LoadingSpinner } from './components/ui/Layout';
import { PERMISSIONS } from './constants/roles';
import { lazyWithReload } from './utils/lazyWithReload';

// Cada pantalla se baja recién cuando se abre.
const CloverSyncView = lazyWithReload(() => import('./views/CloverSyncView'));
const AdminView = lazyWithReload(() => import('./views/AdminView'));
const AccountsView = lazyWithReload(() => import('./views/AccountsView'));

const ScreenLoading = () => (
  <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Cargando pantalla">
    <LoadingSpinner size="lg" />
  </div>
);

const EmployeeRoute = ({ children, employeeRedirectPath = "/cuentas" }) => {
  const { isEmpleado } = useAuth();
  if (isEmpleado()) return <Navigate to={employeeRedirectPath} replace />;
  return children;
};

function AppContent() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 text-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-brand-500 mx-auto"></div>
          <p className="mt-4 text-lg">Cargando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
          }
        }
      `}</style>

      {isAuthenticated() && <Navigation />}

      <main className={`mx-auto px-4 ${isAuthenticated() ? 'py-6' : ''}`}>
        <ScreenErrorBoundary pathname={location.pathname}>
        <Suspense fallback={<ScreenLoading />}>
        <Routes>
          {/* Rutas públicas */}
          <Route path="/login" element={
            isAuthenticated() ? (
              <Navigate to="/cuentas" replace />
            ) : <LoginForm />
          } />

          {/* Rutas protegidas */}
          <Route path="/clover-sync" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.SALES_VIEW}>
                <CloverSyncView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />


          {/* Sin EmployeeRoute a propósito: el empleado también opera cuentas corrientes */}
          <Route path="/cuentas" element={
            <ProtectedRoute permission={PERMISSIONS.ACCOUNTS_VIEW}>
              <AccountsView />
            </ProtectedRoute>
          } />

          <Route path="/admin" element={<Navigate to="/admin/users" replace />} />

          <Route path="/admin/*" element={
            <EmployeeRoute>
              <ProtectedRoute requireAdmin>
                <AdminView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="*" element={
            isAuthenticated() ? (
              <Navigate to="/cuentas" replace />
            ) : <Navigate to="/login" replace />
          } />
        </Routes>
        </Suspense>
        </ScreenErrorBoundary>
      </main>
    </div>
  );
}

export default function AppRoutes() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}
