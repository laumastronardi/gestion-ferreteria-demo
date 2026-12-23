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
const SalaryView = lazyWithReload(() => import('./views/SalaryView'));
const EmployeesView = lazyWithReload(() => import('./views/EmployeesView'));
const ReceiptsView = lazyWithReload(() => import('./views/ReceiptsView'));
const UnifiedStatsView = lazyWithReload(() => import('./views/UnifiedStatsView'));
const FixedExpensesView = lazyWithReload(() => import('./views/FixedExpensesView'));
const SupplierInvoicesView = lazyWithReload(() => import('./views/SupplierInvoicesView'));
const SuppliersView = lazyWithReload(() => import('./views/SuppliersView'));
const DailySalesView = lazyWithReload(() => import('./views/DailySalesView'));
const CloverSyncView = lazyWithReload(() => import('./views/CloverSyncView'));
const ArcaComprobantesView = lazyWithReload(() => import('./views/ArcaComprobantesView'));
const ArcaSyncView = lazyWithReload(() => import('./views/ArcaSyncView'));
const AdminView = lazyWithReload(() => import('./views/AdminView'));

const ScreenLoading = () => (
  <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Cargando pantalla">
    <LoadingSpinner size="lg" />
  </div>
);

const EmployeeRoute = ({ children, employeeRedirectPath = "/supplier-invoices" }) => {
  const { isEmpleado } = useAuth();
  if (isEmpleado()) return <Navigate to={employeeRedirectPath} replace />;
  return children;
};

function AppContent() {
  const { isAuthenticated, isLoading, isEmpleado } = useAuth();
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
          <Route path="/" element={isAuthenticated() ? <Navigate to={isEmpleado() ? "/supplier-invoices" : "/stats"} replace /> : <LoginForm />} />

          <Route path="/login" element={
            isAuthenticated() ? (
              <Navigate to={isEmpleado() ? "/supplier-invoices" : "/stats"} replace />
            ) : <LoginForm />
          } />

          {/* Rutas protegidas */}
          <Route path="/salary" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.SALARY_VIEW}>
                <SalaryView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/employees" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.EMPLOYEES_VIEW}>
                <EmployeesView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/receipts" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.SALARY_VIEW}>
                <ReceiptsView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/daily-sales" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.SALES_VIEW}>
                <DailySalesView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/clover-sync" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.SALES_VIEW}>
                <CloverSyncView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/comprobantes" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.FISCAL_VIEW}>
                <ArcaComprobantesView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/arca-sync" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.FISCAL_VIEW}>
                <ArcaSyncView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/stats" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.STATS_VIEW}>
                <UnifiedStatsView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />
          <Route path="/sales-stats" element={<Navigate to="/stats" replace />} />
          <Route path="/supplier-stats" element={<Navigate to="/stats" replace />} />

          <Route path="/fixed-expenses" element={
            <EmployeeRoute>
              <ProtectedRoute permission={PERMISSIONS.STATS_VIEW}>
                <FixedExpensesView />
              </ProtectedRoute>
            </EmployeeRoute>
          } />

          <Route path="/supplier-invoices" element={
            <ProtectedRoute permission={PERMISSIONS.SUPPLIERS_VIEW}>
              <SupplierInvoicesView />
            </ProtectedRoute>
          } />

          <Route path="/suppliers" element={
            <ProtectedRoute permission={PERMISSIONS.SUPPLIERS_VIEW}>
              <SuppliersView />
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
              <Navigate to={isEmpleado() ? "/supplier-invoices" : "/stats"} replace />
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
