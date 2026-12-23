// @vitest-environment node
/**
 * Humo de la librería xlsx (SheetJS) con las funciones que usa la app:
 * importadores (read, sheet_to_json, SSF.parse_date_code) y exportaciones
 * (book_new, aoa_to_sheet, json_to_sheet, book_append_sheet, write,
 * decode_range, encode_cell). Protege las actualizaciones de versión.
 */
import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

describe('xlsx', () => {
  it('no es la 0.18.x, que quedó sin arreglos de seguridad', () => {
    const [major, minor] = XLSX.version.split('.').map(Number);
    expect(major > 0 || minor >= 20).toBe(true);
  });

  it('exporta y vuelve a leer un libro con las mismas funciones que la app', () => {
    const wb = XLSX.utils.book_new();
    const aoa = XLSX.utils.aoa_to_sheet([['CBU', 'Importe'], ['0000003100000000000001', 1500.5]]);
    const json = XLSX.utils.json_to_sheet([{ proveedor: 'Ferretería Ñandú', total: 1210 }]);
    XLSX.utils.book_append_sheet(wb, aoa, 'Transferencias');
    XLSX.utils.book_append_sheet(wb, json, 'Facturas');

    const range = XLSX.utils.decode_range(aoa['!ref']);
    expect(range.e.r).toBe(1);
    expect(XLSX.utils.encode_cell({ r: 1, c: 1 })).toBe('B2');

    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
    const back = XLSX.read(buffer, { type: 'buffer' });
    expect(back.SheetNames).toEqual(['Transferencias', 'Facturas']);
    expect(XLSX.utils.sheet_to_json(back.Sheets.Facturas)).toEqual([{ proveedor: 'Ferretería Ñandú', total: 1210 }]);
  });

  it('convierte fechas seriales de Excel', () => {
    expect(XLSX.SSF.parse_date_code(45992)).toMatchObject({ y: 2025, m: 12, d: 1 });
  });

  it.each(['ejemplo-facturas', 'ejemplo-ventas', 'plantilla-transferencias'])('lee %s.xlsx', (name) => {
    const path = fileURLToPath(new URL(`../../../public/${name}.xlsx`, import.meta.url));
    const wb = XLSX.read(readFileSync(path), { type: 'buffer' });
    expect(wb.SheetNames.length).toBeGreaterThan(0);
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    expect(XLSX.utils.decode_range(firstSheet['!ref']).e.r).toBeGreaterThanOrEqual(0);
  });
});
