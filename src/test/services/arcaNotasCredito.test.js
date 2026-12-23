import { describe, it, expect } from 'vitest';
import {
  NOTAS_CREDITO as NC_SERVER,
  conSigno,
  esNotaCredito as esNcServer,
} from '../../../server/services/arca/tiposComprobante.js';
import {
  NOTAS_CREDITO as NC_FRONT,
  esNotaCredito,
  importeConSigno,
  tipoComprobanteLabel,
} from '../../constants/arcaTipoComprobante.js';

describe('notas de crédito de ARCA', () => {
  it('la lista del servidor y la del frontend son idénticas', () => {
    expect([...NC_FRONT].sort((a, b) => a - b)).toEqual([...NC_SERVER].sort((a, b) => a - b));
  });

  it.each([3, 8, 13, 21, 53, 110, 112, 113, 114, 203, 208, 213])('%i es nota de crédito', (tipo) => {
    expect(esNotaCredito(tipo)).toBe(true);
    expect(esNcServer(tipo)).toBe(true);
    expect(tipoComprobanteLabel(tipo)).toMatch(/Nota de Crédito/);
  });

  it.each([1, 2, 6, 7, 11, 12, 17, 18, 63, 81])('%i NO es nota de crédito (factura, débito, liquidación)', (tipo) => {
    expect(esNotaCredito(tipo)).toBe(false);
    expect(esNcServer(tipo)).toBe(false);
  });

  it('acepta el tipo como string (así viene de la base)', () => {
    expect(esNotaCredito('3')).toBe(true);
    expect(esNcServer('8')).toBe(true);
  });

  it('importeConSigno: negativo para NC, igual para el resto', () => {
    expect(importeConSigno(3, 1000)).toBe(-1000);
    expect(importeConSigno(8, '250.5')).toBe(-250.5);
    expect(importeConSigno(1, 1000)).toBe(1000);
    expect(importeConSigno(2, 1000)).toBe(1000);
    expect(importeConSigno(1, null)).toBe(0);
  });

  it('conSigno arma un CASE que invierte solo las notas de crédito', () => {
    const sql = conSigno('iva_21');
    expect(sql).toBe(
      `CASE WHEN tipo_comprobante IN (${NC_SERVER.join(', ')}) THEN -iva_21 ELSE iva_21 END`
    );
  });

  it('17 y 18 son liquidaciones de servicios públicos (no "Retención de IVA")', () => {
    expect(tipoComprobanteLabel(17)).toBe('Liquidación Servicios Públicos A');
    expect(tipoComprobanteLabel(18)).toBe('Liquidación Servicios Públicos B');
  });
});
