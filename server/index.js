import './loadEnv.js';
import { initSentry, reportError } from './services/monitoring/sentry.js';
import { GENERIC_MESSAGE } from './middleware/errors.js';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/auth.js';
import employeesRoutes from './routes/employees.js';
import hourlyRatesRoutes from './routes/hourlyRates.js';
import receiptsRoutes from './routes/receipts.js';
import dailySalesRoutes from './routes/dailySales.js';
import cloverRoutes from './routes/cloverSync.js';
import dailyTransactionsRoutes from './routes/dailyTransactions.js';
import fixedExpenseTemplatesRoutes from './routes/fixedExpenseTemplates.js';
import suppliersRoutes from './routes/suppliers.js';
import usersRoutes from './routes/users.js';
import arcaRoutes from './routes/arca.js';
import backupsRoutes from './routes/backups.js';

// Monitoreo de errores (sólo si está SENTRY_DSN). loadEnv.js ya cargó el .env.
initSentry();

const app = express();
const PORT = process.env.PORT || 3001;

// En Vercel, el rewrite envía /api/auth/login como /api?path=auth/login. Restauramos la ruta.
app.use((req, res, next) => {
  if (req.query.path !== undefined) {
    req.url = '/api/' + (req.query.path || '');
    delete req.query.path;
  }
  next();
});

// La app llama a la API desde el mismo dominio (/api, y en dev por el proxy de
// Vite), así que por defecto no se habilita ningún origen cruzado. Si algún día
// hace falta, listar los orígenes en CORS_ORIGINS separados por coma.
const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({ origin: corsOrigins.length ? corsOrigins : false }));
// Headers de seguridad de la API (nosniff, HSTS, sin X-Powered-By, CSP
// restrictiva para respuestas JSON). Los del frontend van en vercel.json.
app.use(helmet());
app.use(express.json({ limit: '10mb' }));

// Auth (sin middleware)
app.use('/api/auth', authRoutes);

// Rutas protegidas
app.use('/api/employees', employeesRoutes);
app.use('/api/hourly-rates', hourlyRatesRoutes);
app.use('/api/receipts', receiptsRoutes);
app.use('/api/daily-sales', dailySalesRoutes);
app.use('/api/clover', cloverRoutes);
app.use('/api/daily-transactions', dailyTransactionsRoutes);
app.use('/api/fixed-expense-templates', fixedExpenseTemplatesRoutes);
app.use('/api/suppliers', suppliersRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/arca', arcaRoutes);
app.use('/api/backups', backupsRoutes);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: 'mysql' });
});

// Último recurso: un error que se escapó de los try/catch de las rutas. Se
// reporta y se responde el mensaje genérico (nunca el error crudo).
app.use((err, req, res, _next) => {
  console.error(`[api] ${req.method} ${req.originalUrl} error no manejado:`, err);
  reportError(err, req);
  if (res.headersSent) return;
  res.status(500).json({ error: GENERIC_MESSAGE });
});

// En Vercel no usamos listen (exportamos el app para serverless), y en los
// tests tampoco: supertest levanta el app en un puerto efímero.
if (process.env.VERCEL !== '1' && !process.env.VITEST) {
  app.listen(PORT, () => {
    console.log(`API MySQL corriendo en http://localhost:${PORT}`);
  });
}

export default app;
