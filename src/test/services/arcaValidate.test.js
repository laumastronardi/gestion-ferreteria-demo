import { describe, it, expect } from 'vitest';
import { validatePayload, validateComprobante } from '../../../server/services/arca/validate.js';

function comprobanteValido(overrides = {}) {
  return {
    fecha_emision: '2026-10-07',
    tipo_comprobante: 1,
    punto_venta: 5,
    numero_desde: 100,
    numero_hasta: 100,
    cae: '86406556225451',
    tipo_doc_contraparte: 80,
    nro_doc_contraparte: '30000002010',
    denominacion_contraparte: 'CONTRAPARTE DE PRUEBA',
    tipo_cambio: 1,
    moneda: '$',
    imp_neto_gravado_iva_0: 0,
    iva_2_5: 0,
    imp_neto_gravado_iva_2_5: 0,
    iva_5: 0,
    imp_neto_gravado_iva_5: 0,
    iva_10_5: 0,
    imp_neto_gravado_iva_10_5: 0,
    iva_21: 6835.24,
    imp_neto_gravado_iva_21: 32548.76,
    iva_27: 0,
    imp_neto_gravado_iva_27: 0,
    imp_neto_gravado_total: 32548.76,
    imp_neto_no_gravado: 0,
    imp_op_exentas: 0,
    otros_tributos: 0,
    total_iva: 6835.24,
    imp_total: 39384.0,
    ...overrides,
  };
}

describe('validateComprobante', () => {
  it('acepta un comprobante válido', () => {
    expect(validateComprobante(comprobanteValido(), 0)).toBeNull();
  });

  it('acepta denominacion_contraparte null (consumidor final)', () => {
    expect(validateComprobante(comprobanteValido({ denominacion_contraparte: null }), 0)).toBeNull();
  });

  it('rechaza fecha_emision con formato inválido', () => {
    expect(validateComprobante(comprobanteValido({ fecha_emision: '07/10/2026' }), 0)).toMatch(/fecha_emision/);
  });

  it('rechaza tipo_comprobante no entero', () => {
    expect(validateComprobante(comprobanteValido({ tipo_comprobante: '1' }), 0)).toMatch(/tipo_comprobante/);
  });

  it('rechaza cae vacío', () => {
    expect(validateComprobante(comprobanteValido({ cae: '' }), 0)).toMatch(/cae/);
  });

  it('acepta cae nulo (contraparte no electrónica)', () => {
    expect(validateComprobante(comprobanteValido({ cae: null }), 0)).toBeNull();
  });

  it('rechaza un campo de monto faltante', () => {
    const c = comprobanteValido();
    delete c.imp_total;
    expect(validateComprobante(c, 3)).toMatch(/comprobantes\[3\].*imp_total/);
  });

  it('rechaza un campo de monto no numérico', () => {
    expect(validateComprobante(comprobanteValido({ iva_21: '6835,24' }), 0)).toMatch(/iva_21/);
  });
});

describe('validatePayload', () => {
  it('acepta un lote válido que crea la corrida (sin runId)', () => {
    const r = validatePayload({
      triggerSrc: 'cron',
      range: { from: '2026-09-09', to: '2026-10-08' },
      direccion: 'emitido',
      comprobantes: [comprobanteValido()],
    });
    expect(r).toEqual({ ok: true, kind: 'batch' });
  });

  it('acepta un lote válido que continúa una corrida (con runId)', () => {
    const r = validatePayload({
      runId: 42,
      direccion: 'recibido',
      comprobantes: [comprobanteValido()],
    });
    expect(r).toEqual({ ok: true, kind: 'batch' });
  });

  it('rechaza un lote sin runId que no trae triggerSrc', () => {
    const r = validatePayload({
      range: { from: '2026-09-09', to: '2026-10-08' },
      direccion: 'emitido',
      comprobantes: [comprobanteValido()],
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/triggerSrc/);
  });

  it('rechaza un lote sin runId que no trae range', () => {
    const r = validatePayload({
      triggerSrc: 'manual',
      direccion: 'emitido',
      comprobantes: [comprobanteValido()],
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/range/);
  });

  it('rechaza direccion inválida', () => {
    const r = validatePayload({ runId: 1, direccion: 'ambos', comprobantes: [] });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/direccion/);
  });

  it('rechaza comprobantes que no es un array', () => {
    const r = validatePayload({ runId: 1, direccion: 'emitido', comprobantes: {} });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/array/);
  });

  it('rechaza un payload malformado dentro del lote', () => {
    const r = validatePayload({
      runId: 1,
      direccion: 'emitido',
      comprobantes: [comprobanteValido(), { fecha_emision: 'no-es-una-fecha' }],
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/comprobantes\[1\]/);
  });

  it('rechaza un lote sobredimensionado', () => {
    const comprobantes = Array.from({ length: 5001 }, () => comprobanteValido());
    const r = validatePayload({ runId: 1, direccion: 'emitido', comprobantes });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/máximo/);
  });

  it('acepta un cierre final con runId', () => {
    expect(validatePayload({ runId: 7, final: true, tramosCount: 2 })).toEqual({ ok: true, kind: 'final' });
  });

  it('rechaza un cierre final sin runId', () => {
    const r = validatePayload({ final: true });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/runId/);
  });

  it('acepta un reporte de error con runId', () => {
    expect(validatePayload({ runId: 7, error: 'login falló' })).toEqual({ ok: true, kind: 'error' });
  });

  it('acepta un reporte de error sin runId (falló antes de crear la corrida), con triggerSrc y range', () => {
    const r = validatePayload({
      triggerSrc: 'cron',
      range: { from: '2026-09-09', to: '2026-10-08' },
      error: 'login falló',
    });
    expect(r).toEqual({ ok: true, kind: 'error' });
  });

  it('rechaza un reporte de error sin runId y sin triggerSrc/range', () => {
    const r = validatePayload({ error: 'login falló' });
    expect(r.ok).toBe(false);
  });

  it('rechaza un body que no es un objeto', () => {
    expect(validatePayload(null).ok).toBe(false);
    expect(validatePayload('texto').ok).toBe(false);
  });
});
