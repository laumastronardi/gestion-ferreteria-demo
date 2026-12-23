import { describe, it, expect, vi } from 'vitest';
import { createLoginRateLimiter, clientIp } from '../../../server/middleware/loginRateLimit.js';

const req = (ip) => ({ headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` } });

function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: null };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
}

function attempt(limiter, r) {
  const res = fakeRes();
  const next = vi.fn();
  limiter.middleware(r, res, next);
  return { res, passed: next.mock.calls.length === 1 };
}

describe('loginRateLimiter', () => {
  it('deja pasar hasta agotar los fallos y después responde 429 con Retry-After', () => {
    let t = 0;
    const limiter = createLoginRateLimiter({ maxFailures: 3, windowMs: 60_000, now: () => t });
    const r = req('1.1.1.1');

    for (let i = 0; i < 3; i++) {
      expect(attempt(limiter, r).passed).toBe(true);
      limiter.recordFailure(r);
    }

    const { res, passed } = attempt(limiter, r);
    expect(passed).toBe(false);
    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('60');
  });

  it('el bloqueo vence al terminar la ventana', () => {
    let t = 0;
    const limiter = createLoginRateLimiter({ maxFailures: 1, windowMs: 1000, now: () => t });
    const r = req('2.2.2.2');
    limiter.recordFailure(r);
    expect(attempt(limiter, r).passed).toBe(false);

    t = 1000;
    expect(attempt(limiter, r).passed).toBe(true);
  });

  it('un login correcto resetea el contador', () => {
    const limiter = createLoginRateLimiter({ maxFailures: 2, windowMs: 60_000 });
    const r = req('3.3.3.3');
    limiter.recordFailure(r);
    limiter.recordSuccess(r);
    limiter.recordFailure(r);
    expect(attempt(limiter, r).passed).toBe(true);
  });

  it('cuenta cada IP por separado', () => {
    const limiter = createLoginRateLimiter({ maxFailures: 1, windowMs: 60_000 });
    limiter.recordFailure(req('4.4.4.4'));
    expect(attempt(limiter, req('4.4.4.4')).passed).toBe(false);
    expect(attempt(limiter, req('5.5.5.5')).passed).toBe(true);
  });
});

describe('clientIp', () => {
  it('toma el primer valor de x-forwarded-for', () => {
    expect(clientIp(req('9.9.9.9'))).toBe('9.9.9.9');
  });

  it('cae a req.ip sin header', () => {
    expect(clientIp({ headers: {}, ip: '127.0.0.1' })).toBe('127.0.0.1');
  });
});
