// @vitest-environment node
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createRequire } from 'module';
import { sendError, GENERIC_MESSAGE, DUPLICATE_MESSAGE } from '../../../server/middleware/errors.js';

const jwt = createRequire(new URL('../../../server/index.js', import.meta.url))('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret';

vi.mock('../../../server/db/connection.js', () => ({
  query: vi.fn(async () => []),
  queryOne: vi.fn(async (sql, params = []) =>
    /FROM user_profiles WHERE id = \?/.test(sql) && params[0] === 'u-admin'
      ? { id: 'u-admin', email: 'a@test', full_name: 'A', role: 'admin', is_active: 1 }
      : null
  ),
  pool: { getConnection: vi.fn() },
}));

function fakeRes() {
  const res = { statusCode: 200, body: null, req: { method: 'GET', originalUrl: '/api/x' } };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
}

const mysqlError = (code, message) => Object.assign(new Error(message), { code });

describe('sendError', () => {
  let logSpy;
  beforeEach(() => { logSpy = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => logSpy.mockRestore());

  it('un error inesperado responde 500 genérico y loguea el detalle', () => {
    const err = mysqlError('ER_BAD_FIELD_ERROR', "Unknown column 'secreto' in 'field list'");
    const res = sendError(fakeRes(), err);
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: GENERIC_MESSAGE });
    expect(JSON.stringify(res.body)).not.toContain('secreto');
    expect(logSpy).toHaveBeenCalled();
  });

  it('conserva el formato de respuesta del router', () => {
    const res = sendError(fakeRes(), new Error('x'), { data: null, success: false });
    expect(res.body).toEqual({ data: null, success: false, error: GENERIC_MESSAGE });
  });

  it('un duplicado responde 409 con mensaje claro y sin el índice', () => {
    const err = mysqlError('ER_DUP_ENTRY', "Duplicate entry '1-F-1' for key 'supplier_invoices.idx_unique'");
    const res = sendError(fakeRes(), err, { data: null });
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ data: null, error: DUPLICATE_MESSAGE });
  });

  it('borrar algo referenciado responde 409', () => {
    const res = sendError(fakeRes(), mysqlError('ER_ROW_IS_REFERENCED_2', 'Cannot delete or update a parent row'));
    expect(res.statusCode).toBe(409);
  });

  it('un error con expose muestra su mensaje', () => {
    const err = Object.assign(new Error('Faltan credenciales de Clover'), { expose: true });
    const res = sendError(fakeRes(), err);
    expect(res.statusCode).toBe(500);
    expect(res.body.error).toBe('Faltan credenciales de Clover');
  });
});

describe('rutas reales', () => {
  let app;
  let db;
  beforeAll(async () => {
    app = (await import('../../../server/index.js')).default;
    db = await import('../../../server/db/connection.js');
  });

  it('un fallo de MySQL no llega al navegador', async () => {
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.query.mockRejectedValueOnce(mysqlError('ER_NO_SUCH_TABLE', "Table 'gestion_demo.employees' doesn't exist"));

    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${jwt.sign({ userId: 'u-admin' }, 'test-jwt-secret')}`);

    expect(res.status).toBe(500);
    expect(res.body.error).toBe(GENERIC_MESSAGE);
    expect(JSON.stringify(res.body)).not.toContain('gestion_demo');
    logSpy.mockRestore();
  });
});

describe('authMiddleware', () => {
  const conToken = async (token) => {
    const { authMiddleware } = await import('../../../server/middleware/auth.js');
    const res = fakeRes();
    const next = vi.fn();
    await authMiddleware({ headers: { authorization: `Bearer ${token}` } }, res, next);
    return { res, next };
  };

  it('si se cae la base responde 500, no 401: con un 401 la app le cierra la sesión a la gente', async () => {
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { queryOne } = await import('../../../server/db/connection.js');
    queryOne.mockRejectedValueOnce(mysqlError('ECONNREFUSED', 'connect ECONNREFUSED'));
    const { res, next } = await conToken(jwt.sign({ userId: 'u-admin' }, process.env.JWT_SECRET));
    expect(res.statusCode).toBe(500);
    expect(next).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('un token vencido responde 401', async () => {
    const { res, next } = await conToken(jwt.sign({ userId: 'u-admin' }, process.env.JWT_SECRET, { expiresIn: -1 }));
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });
});
