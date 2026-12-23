import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { configureDateSettings } from './utils/dateConfig';
import { initSentry } from './config/sentry.jsx';

// Inicializar Sentry para monitoreo de errores
initSentry();

// Aplicar configuración global de fechas al inicio
configureDateSettings();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
