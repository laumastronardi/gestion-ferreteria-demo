import { describe, it, expect } from 'vitest';
import { parseBackupKey, isValidBackupKey, BACKUP_PREFIX } from '../../../server/services/backups/keys.js';

describe('parseBackupKey', () => {
  it('parsea un backup automático', () => {
    const key = 'db-backups/2026/11/gestion_demo-20261107T060012Z-automatico.sql.gz';
    expect(parseBackupKey(key)).toEqual({
      key,
      database: 'gestion_demo',
      origen: 'automatico',
      createdAt: '2026-11-07T06:00:12.000Z',
      fileName: 'gestion_demo-20261107T060012Z-automatico.sql.gz',
    });
  });

  it('parsea un backup manual', () => {
    const r = parseBackupKey('db-backups/2026/01/app-20260131T235959Z-manual.sql.gz');
    expect(r.origen).toBe('manual');
    expect(r.createdAt).toBe('2026-01-31T23:59:59.000Z');
  });

  it.each([
    ['prefijo ajeno', 'otros/2026/11/app-20261107T060012Z-manual.sql.gz'],
    ['sin prefijo', '2026/11/app-20261107T060012Z-manual.sql.gz'],
    ['path traversal', 'db-backups/2026/11/../../secreto-20261107T060012Z-manual.sql.gz'],
    ['origen desconocido', 'db-backups/2026/11/app-20261107T060012Z-otro.sql.gz'],
    ['extensión distinta', 'db-backups/2026/11/app-20261107T060012Z-manual.sql'],
    ['carpeta que no coincide con la fecha', 'db-backups/2026/10/app-20261107T060012Z-manual.sql.gz'],
    ['fecha imposible', 'db-backups/2026/02/app-20260231T060012Z-manual.sql.gz'],
    ['mes 13', 'db-backups/2026/13/app-20261307T060012Z-manual.sql.gz'],
    ['timestamp sin Z', 'db-backups/2026/11/app-20261107T060012-manual.sql.gz'],
    ['caracteres raros en la base', 'db-backups/2026/11/a$b-20261107T060012Z-manual.sql.gz'],
    ['vacío', ''],
    ['no string', 42],
    ['null', null],
  ])('rechaza: %s', (_, key) => {
    expect(parseBackupKey(key)).toBeNull();
    expect(isValidBackupKey(key)).toBe(false);
  });

  it('el orden lexicográfico de las claves es el cronológico', () => {
    const keys = [
      'db-backups/2026/11/app-20261107T060012Z-automatico.sql.gz',
      'db-backups/2025/12/app-20251231T235959Z-manual.sql.gz',
      'db-backups/2026/11/app-20261107T154200Z-manual.sql.gz',
    ];
    const porNombre = [...keys].sort();
    const porFecha = [...keys].sort(
      (a, b) => Date.parse(parseBackupKey(a).createdAt) - Date.parse(parseBackupKey(b).createdAt)
    );
    expect(porNombre).toEqual(porFecha);
  });

  it('expone el prefijo del contrato', () => {
    expect(BACKUP_PREFIX).toBe('db-backups/');
  });
});
