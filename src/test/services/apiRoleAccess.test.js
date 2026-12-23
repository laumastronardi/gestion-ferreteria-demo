// @vitest-environment node
/**
 * Control de acceso por rol en la API (no en la UI).
 *
 * El rol empleado sólo opera compras (/suppliers). Todo lo demás —sueldos, recibos, ventas, caja, Clover— tiene
 * que devolver 403 aunque el empleado tenga un token válido.
 */
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import { createRequire } from 'module';

// jsonwebtoken es dependencia del server (server/package.json), no de la raíz.
const jwt = createRequire(new URL('../../../server/index.js', import.meta.url))('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret';
process.env.CRON_SECRET = 'test-cron-secret';
delete process.env.CLOVER_API_TOKEN;
delete process.env.CLOVER_MERCHANT_ID;

const USERS = {
  'u-admin': { id: 'u-admin', email: 'admin@test', full_name: 'Admin', role: 'admin', is_active: 1 },
  'u-empleado': { id: 'u-empleado', email: 'empleado@test', full_name: 'Empleado', role: 'empleado', is_active: 1 },
};

// La base: authMiddleware busca al usuario por id; el resto de las consultas
// devuelve vacío (alcanza para que los handlers respondan sin datos).
vi.mock('../../../server/db/connection.js', () => {
  const query = vi.fn(async () => []);
  const queryOne = vi.fn(async (sql, params = []) => {
    if (/FROM user_profiles WHERE id = \?/.test(sql)) return USERS[params[0]] || null;
    return null;
  });
  return { query, queryOne, pool: { getConnection: vi.fn() } };
});

// Nunca hablar con Clover de verdad.
vi.mock('../../../server/services/clover/sync.js', () => ({
  syncRange: vi.fn(async () => ({ ok: true, dryRun: true })),
  getRecentRuns: vi.fn(async () => []),
  recentRange: vi.fn(() => ({ startDate: '2026-01-01', endDate: '2026-01-02' })),
  today: vi.fn(() => '2026-01-02'),
}));
vi.mock('../../../server/services/clover/client.js', () => ({
  getConfig: vi.fn(() => ({
    merchants: [{ numero: 1, merchantId: 'm', token: 't', tokenVar: 'CLOVER_API_TOKEN' }],
    baseUrl: 'https://x',
    timezone: 'America/Argentina/Buenos_Aires',
  })),
  getTenders: vi.fn(async () => []),
  posnetLabel: (m) => `Posnet ${m.numero}`,
}));

let app;
beforeAll(async () => {
  app = (await import('../../../server/index.js')).default;
});

const tokenFor = (userId) => `Bearer ${jwt.sign({ userId }, process.env.JWT_SECRET)}`;
const ADMIN = tokenFor('u-admin');
const EMPLEADO = tokenFor('u-empleado');

const call = (method, path, auth) => {
  const req = request(app)[method](path);
  return auth ? req.set('Authorization', auth) : req;
};

const ADMIN_ONLY = [
  ['get', '/api/employees'],
  ['delete', '/api/employees/1'],
  ['get', '/api/hourly-rates/employee/1'],
  ['get', '/api/receipts'],
  ['get', '/api/receipts/stats'],
  ['get', '/api/daily-sales'],
  ['post', '/api/daily-sales'],
  ['get', '/api/daily-transactions'],
  ['get', '/api/fixed-expense-templates'],
  ['get', '/api/clover/status'],
  ['get', '/api/clover/tenders'],
  ['post', '/api/clover/sync'],
  ['get', '/api/users'],
  ['get', '/api/arca/status'],
  ['get', '/api/arca/comprobantes/totales'],
];

describe('rutas sólo para admin', () => {
  it.each(ADMIN_ONLY)('%s %s sin token -> 401', async (method, path) => {
    const res = await call(method, path);
    expect(res.status).toBe(401);
  });

  it.each(ADMIN_ONLY)('%s %s como empleado -> 403', async (method, path) => {
    const res = await call(method, path, EMPLEADO);
    expect(res.status).toBe(403);
  });

  it.each(ADMIN_ONLY)('%s %s como admin -> pasa el control de acceso', async (method, path) => {
    const res = await call(method, path, ADMIN);
    expect([401, 403]).not.toContain(res.status);
  });
});

describe('rutas que el empleado sí usa', () => {
  it.each([
    ['get', '/api/suppliers'],
    ['get', '/api/suppliers/invoices'],
  ])('%s %s como empleado -> 200', async (method, path) => {
    const res = await call(method, path, EMPLEADO);
    expect(res.status).toBe(200);
  });
});

describe('sync de Clover por cron', () => {
  it('el cron con CRON_SECRET sincroniza sin sesión de usuario', async () => {
    const res = await call('get', '/api/clover/sync', 'Bearer test-cron-secret');
    expect(res.status).toBe(200);
  });

  it('un secreto incorrecto no pasa', async () => {
    const res = await call('get', '/api/clover/sync', 'Bearer otro-secreto');
    expect(res.status).toBe(401);
  });
});
