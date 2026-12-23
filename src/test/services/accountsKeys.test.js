import { describe, it, expect } from 'vitest';
import {
  buildAccountsKey,
  parseAccountsKey,
  isValidAccountsKey,
  budgetsPrefix,
  kindPrefix,
} from '../../../server/services/accounts/keys.js';

const UUID = '3f2b8c1e-9d4a-4b7e-8a21-5c6d7e8f9a0b';

describe('buildAccountsKey', () => {
  it('arma la clave con año y mes UTC y el uuid', () => {
    const key = buildAccountsKey('gestion_demo', 'presupuestos', new Date(Date.UTC(2026, 10, 7, 12)), UUID);
    expect(key).toBe(`cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf`);
  });

  it('usa UTC: el 1/1 a las 00:30 UTC cae en enero aunque en Argentina sea diciembre', () => {
    const key = buildAccountsKey('gestion_demo', 'presupuestos', new Date(Date.UTC(2027, 0, 1, 0, 30)), UUID);
    expect(key).toBe(`cuentas/gestion_demo/presupuestos/2027/01/${UUID}.pdf`);
  });

  it('genera claves distintas en cada llamada y siempre válidas', () => {
    const a = buildAccountsKey('gestion_prod');
    const b = buildAccountsKey('gestion_prod');
    expect(a).not.toBe(b);
    expect(a.startsWith(budgetsPrefix('gestion_prod'))).toBe(true);
    expect(isValidAccountsKey(a)).toBe(true);
    expect(isValidAccountsKey(b)).toBe(true);
  });
});

describe('parseAccountsKey', () => {
  it('parsea una clave válida', () => {
    expect(parseAccountsKey(`cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf`)).toEqual({
      key: `cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf`,
      folder: 'gestion_demo',
      kind: 'presupuestos',
      year: 2026,
      month: 11,
      uuid: UUID,
    });
  });

  it.each([
    ['prefijo de backups', `db-backups/2026/11/${UUID}.pdf`],
    ['sin prefijo', `2026/11/${UUID}.pdf`],
    ['otra carpeta de cuentas', `cuentas/gestion_demo/remitos/2026/11/${UUID}.pdf`],
    ['tipo en mayúsculas', `cuentas/gestion_demo/Facturas/2026/11/${UUID}.pdf`],
    ['sin entorno (formato viejo)', `cuentas/presupuestos/2026/11/${UUID}.pdf`],
    ['carpeta con caracteres inválidos', `cuentas/mi-base/presupuestos/2026/11/${UUID}.pdf`],
    ['carpeta vacía', `cuentas//presupuestos/2026/11/${UUID}.pdf`],
    ['path traversal', `cuentas/gestion_demo/presupuestos/2026/11/../../../db-backups/${UUID}.pdf`],
    ['path traversal en el nombre', 'cuentas/gestion_demo/presupuestos/2026/11/../x.pdf'],
    ['barra inicial', `/cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf`],
    ['extensión distinta', `cuentas/gestion_demo/presupuestos/2026/11/${UUID}.exe`],
    ['doble extensión', `cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf.exe`],
    ['uuid inválido', 'cuentas/gestion_demo/presupuestos/2026/11/no-es-un-uuid.pdf'],
    ['uuid en mayúsculas', `cuentas/gestion_demo/presupuestos/2026/11/${UUID.toUpperCase()}.pdf`],
    ['mes 13', `cuentas/gestion_demo/presupuestos/2026/13/${UUID}.pdf`],
    ['mes 00', `cuentas/gestion_demo/presupuestos/2026/00/${UUID}.pdf`],
    ['mes de un dígito', `cuentas/gestion_demo/presupuestos/2026/1/${UUID}.pdf`],
    ['salto de línea al final', `cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf\n`],
  ])('rechaza %s', (_, key) => {
    expect(parseAccountsKey(key)).toBeNull();
    expect(isValidAccountsKey(key)).toBe(false);
  });

  it.each([[null], [undefined], [42], [{}], ['']])('rechaza entradas que no son string: %p', (v) => {
    expect(parseAccountsKey(v)).toBeNull();
  });

  it('rechaza claves demasiado largas', () => {
    expect(parseAccountsKey(`cuentas/gestion_demo/presupuestos/2026/11/${'a'.repeat(300)}.pdf`)).toBeNull();
  });
});

describe('separación por base', () => {
  const stagingKey = `cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf`;
  const prodKey = `cuentas/gestion_prod/presupuestos/2026/11/${UUID}.pdf`;

  it('arma la clave en la carpeta de la base', () => {
    expect(buildAccountsKey('gestion_prod', 'presupuestos', new Date(Date.UTC(2026, 10, 7)), UUID)).toBe(prodKey);
  });

  it('con folder, solo acepta claves de esa base', () => {
    expect(parseAccountsKey(stagingKey, 'gestion_demo')).not.toBeNull();
    expect(parseAccountsKey(prodKey, 'gestion_demo')).toBeNull();
    expect(parseAccountsKey(stagingKey, 'gestion_prod')).toBeNull();
    expect(parseAccountsKey(prodKey, 'gestion_prod').folder).toBe('gestion_prod');
  });

  it.each([[undefined], [''], ['mi-base'], ['../db-backups'], ['a'.repeat(65)]])('buildAccountsKey rechaza la carpeta %p', (env) => {
    expect(() => buildAccountsKey(env)).toThrow();
  });
});

describe('tipo de PDF (presupuestos | facturas)', () => {
  const budgetKey = `cuentas/gestion_demo/presupuestos/2026/11/${UUID}.pdf`;
  const invoiceKey = `cuentas/gestion_demo/facturas/2026/11/${UUID}.pdf`;

  it('el tipo por defecto es presupuestos (compatibilidad con la Etapa 1)', () => {
    expect(buildAccountsKey('gestion_demo').startsWith('cuentas/gestion_demo/presupuestos/')).toBe(true);
  });

  it('arma claves de facturas', () => {
    expect(buildAccountsKey('gestion_demo', 'facturas', new Date(Date.UTC(2026, 10, 7)), UUID)).toBe(invoiceKey);
    expect(kindPrefix('gestion_demo', 'facturas')).toBe('cuentas/gestion_demo/facturas/');
  });

  it('parsea y devuelve el tipo', () => {
    expect(parseAccountsKey(invoiceKey).kind).toBe('facturas');
    expect(parseAccountsKey(budgetKey).kind).toBe('presupuestos');
  });

  it('con kind, solo acepta claves de ese tipo', () => {
    expect(parseAccountsKey(invoiceKey, 'gestion_demo', 'facturas')).not.toBeNull();
    expect(parseAccountsKey(budgetKey, 'gestion_demo', 'facturas')).toBeNull();
    expect(parseAccountsKey(invoiceKey, undefined, 'presupuestos')).toBeNull();
    expect(isValidAccountsKey(budgetKey, undefined, 'presupuestos')).toBe(true);
  });

  it.each([['remitos'], [''], ['../facturas'], ['Facturas']])('buildAccountsKey rechaza el tipo %p', (kind) => {
    expect(() => buildAccountsKey('gestion_prod', kind)).toThrow();
  });
});
