// @vitest-environment node
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import { readFileSync } from 'fs';


vi.mock('../../../server/db/connection.js', () => ({
  query: vi.fn(async () => []),
  queryOne: vi.fn(async () => null),
  pool: { getConnection: vi.fn() },
}));

describe('headers de seguridad de la API (helmet)', () => {
  let res;
  beforeAll(async () => {
    const app = (await import('../../../server/index.js')).default;
    res = await request(app).get('/api/health');
  });

  it('no anuncia Express', () => {
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('manda nosniff, HSTS y no permite embeber', () => {
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'self'");
  });
});

describe('headers del frontend (vercel.json)', () => {
  const vercel = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf-8'));
  const rule = vercel.headers.find((h) => h.source.includes('api'));
  const header = (key) => rule.headers.find((h) => h.key === key)?.value;

  it('aplican a todo menos /api (la API tiene los suyos)', () => {
    const re = new RegExp(`^${rule.source}$`);
    expect(re.test('/')).toBe(true);
    expect(re.test('/supplier-invoices')).toBe(true);
    expect(re.test('/api/health')).toBe(false);
  });

  it('la CSP permite lo que usa la app: S3, Sentry, vistas previas blob:', () => {
    const csp = header('Content-Security-Policy-Report-Only');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.amazonaws\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.sentry\.io/);
    expect(csp).toMatch(/img-src [^;]*blob:/);
    expect(csp).toContain("object-src 'none'");
  });

  it('no se puede embeber la app en otro sitio', () => {
    expect(header('X-Frame-Options')).toBe('DENY');
  });
});
