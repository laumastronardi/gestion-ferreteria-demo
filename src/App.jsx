import React from 'react';
import { AuthProvider } from './contexts/AuthContext';
import AppRoutes from './routes.jsx';
import { withSentryErrorBoundary } from './config/sentry.jsx';

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

// Envolver la aplicación con el boundary de errores de Sentry
export default withSentryErrorBoundary(App);
