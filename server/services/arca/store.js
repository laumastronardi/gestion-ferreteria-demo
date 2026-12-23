import { pool, query, queryOne } from '../../db/connection.js';
import { coberturaSinHuecos } from './cobertura.js';
import { conSigno } from './tiposComprobante.js';

const CAMPOS_MONTO = [
  'imp_neto_gravado_iva_0', 'iva_2_5', 'imp_neto_gravado_iva_2_5',
  'iva_5', 'imp_neto_gravado_iva_5',
  'iva_10_5', 'imp_neto_gravado_iva_10_5',
  'iva_21', 'imp_neto_gravado_iva_21',
  'iva_27', 'imp_neto_gravado_iva_27',
  'imp_neto_gravado_total', 'imp_neto_no_gravado', 'imp_op_exentas',
  'otros_tributos', 'total_iva', 'imp_total',
];

/**
 * Upsert por clave natural, **sin barrido del rango** — a propósito, a
 * diferencia del molde de Clover. La detección
 * de bajas es non-goal explícito, y borrar por ausencia sería peligroso (una
 * corrida que scrapea mal una página borraría comprobantes fiscales reales).
 * Sólo inserta y actualiza; nunca borra.
 *
 * No distingue cuántas filas eran nuevas de cuántas ya existían: en este
 * setup `affectedRows` de `ON DUPLICATE KEY UPDATE` no sigue la convención
 * 1=insert/2=update-con-cambio/0=update-sin-cambio (se midió: da 1 siempre,
 * haya o no fila previa), así que distinguirlo de forma confiable exigiría
 * una consulta extra por fila. No hace falta: lo único que importa es
 * que la cantidad total no cambie al reprocesar, no el desglose.
 */
export async function upsertComprobantes(direccion, comprobantes) {
  if (!comprobantes.length) return;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    for (const c of comprobantes) {
      await conn.query(
        `INSERT INTO arca_comprobantes (
           direccion, fecha_emision, tipo_comprobante, punto_venta, numero_desde, numero_hasta,
           cae, tipo_doc_contraparte, nro_doc_contraparte, denominacion_contraparte,
           tipo_cambio, moneda,
           imp_neto_gravado_iva_0, iva_2_5, imp_neto_gravado_iva_2_5, iva_5, imp_neto_gravado_iva_5,
           iva_10_5, imp_neto_gravado_iva_10_5, iva_21, imp_neto_gravado_iva_21,
           iva_27, imp_neto_gravado_iva_27,
           imp_neto_gravado_total, imp_neto_no_gravado, imp_op_exentas, otros_tributos,
           total_iva, imp_total
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           cae = VALUES(cae),
           denominacion_contraparte = VALUES(denominacion_contraparte),
           tipo_cambio = VALUES(tipo_cambio),
           moneda = VALUES(moneda),
           imp_neto_gravado_iva_0 = VALUES(imp_neto_gravado_iva_0),
           iva_2_5 = VALUES(iva_2_5),
           imp_neto_gravado_iva_2_5 = VALUES(imp_neto_gravado_iva_2_5),
           iva_5 = VALUES(iva_5),
           imp_neto_gravado_iva_5 = VALUES(imp_neto_gravado_iva_5),
           iva_10_5 = VALUES(iva_10_5),
           imp_neto_gravado_iva_10_5 = VALUES(imp_neto_gravado_iva_10_5),
           iva_21 = VALUES(iva_21),
           imp_neto_gravado_iva_21 = VALUES(imp_neto_gravado_iva_21),
           iva_27 = VALUES(iva_27),
           imp_neto_gravado_iva_27 = VALUES(imp_neto_gravado_iva_27),
           imp_neto_gravado_total = VALUES(imp_neto_gravado_total),
           imp_neto_no_gravado = VALUES(imp_neto_no_gravado),
           imp_op_exentas = VALUES(imp_op_exentas),
           otros_tributos = VALUES(otros_tributos),
           total_iva = VALUES(total_iva),
           imp_total = VALUES(imp_total)`,
        [
          direccion, c.fecha_emision, c.tipo_comprobante, c.punto_venta, c.numero_desde, c.numero_hasta,
          c.cae, c.tipo_doc_contraparte, c.nro_doc_contraparte, c.denominacion_contraparte ?? null,
          c.tipo_cambio, c.moneda,
          ...CAMPOS_MONTO.map((campo) => c[campo]),
        ]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** Abre una corrida en estado `running`. Devuelve su id. */
export async function createRun({ range, triggerSrc }) {
  const result = await query(
    `INSERT INTO arca_sync_runs (range_start, range_end, status, trigger_src)
     VALUES (?, ?, 'running', ?)`,
    [range.from, range.to, triggerSrc]
  );
  return result.insertId;
}

/** Suma lo procesado en un tramo+dirección a la corrida ya abierta. */
export async function appendRunCounts(runId, { direccion, count, amount }) {
  const columna = direccion === 'emitido' ? 'emitidos_count' : 'recibidos_count';
  await query(
    `UPDATE arca_sync_runs
        SET ${columna} = ${columna} + ?, total_amount = total_amount + ?
      WHERE id = ?`,
    [count, amount, runId]
  );
}

/** Cierra una corrida en éxito. */
export async function finishRun(runId, { tramosCount } = {}) {
  await query(
    `UPDATE arca_sync_runs SET status = 'ok', tramos_count = ? WHERE id = ?`,
    [tramosCount ?? 0, runId]
  );
}

/**
 * Cierra una corrida en error — o la crea directamente en error si todavía no
 * existía (el login puede fallar antes del primer POST exitoso, y ese fallo
 * igual tiene que quedar visible en el panel).
 */
export async function failRun({ runId, range, triggerSrc, error }) {
  if (runId) {
    await query(`UPDATE arca_sync_runs SET status = 'error', error = ? WHERE id = ?`, [error, runId]);
    return runId;
  }
  const result = await query(
    `INSERT INTO arca_sync_runs (range_start, range_end, status, trigger_src, error)
     VALUES (?, ?, 'error', ?, ?)`,
    [range.from, range.to, triggerSrc, error]
  );
  return result.insertId;
}

/**
 * Última corrida + historial reciente, para el panel de estado, y qué fechas
 * están sincronizadas (`synced_from` y `synced_until`; null si todavía ninguna).
 * No cuentan las corridas que no trajeron nada: pueden ser un scraping roto.
 * Si se pidió un rango con fechas futuras, vale hasta el día en que corrió
 * (`created_at` está en UTC y Argentina son 3 horas menos).
 */
export async function getStatus(limit = 10) {
  const runs = await query(
    `SELECT id, range_start, range_end, status, trigger_src,
            emitidos_count, recibidos_count, tramos_count, total_amount, error,
            created_at, updated_at
       FROM arca_sync_runs
      ORDER BY id DESC
      LIMIT ?`,
    [limit]
  );
  const rangos = await query(
    `SELECT range_start AS desde, LEAST(range_end, DATE(created_at - INTERVAL 3 HOUR)) AS hasta
       FROM arca_sync_runs
      WHERE status = 'ok' AND emitidos_count + recibidos_count > 0
      ORDER BY hasta DESC`
  );
  return { last_run: runs[0] || null, runs, ...coberturaSinHuecos(rangos) };
}

const FILTROS_PERMITIDOS = {
  direccion: 'direccion = ?',
  from: 'fecha_emision >= ?',
  to: 'fecha_emision <= ?',
  cuit: 'nro_doc_contraparte = ?',
  numero: '(numero_desde <= ? AND numero_hasta >= ?)',
};

// Whitelist obligatoria: sortBy/sortDir vienen de la query string, y entran
// directo al ORDER BY (no se puede parametrizar un nombre de columna con `?`).
const ORDEN_PERMITIDO = {
  fecha: 'fecha_emision',
  tipo: 'tipo_comprobante',
  punto_venta: 'punto_venta',
  numero: 'numero_desde',
  doc: 'nro_doc_contraparte',
  importe: 'imp_total',
  cae: 'cae',
  direccion: 'direccion',
};

/** "1,6,11" o [1,6,11] -> [1,6,11]; descarta lo que no sea un entero. */
function parseTipos(tipos) {
  if (!tipos) return [];
  const crudos = Array.isArray(tipos) ? tipos : String(tipos).split(',');
  return crudos.map((t) => parseInt(t, 10)).filter((n) => Number.isInteger(n));
}

/** Mismo WHERE para el listado paginado y para los totales — un filtro, una sola definición. */
function construirWhere({ direccion, from, to, cuit, numero, tipos }) {
  const where = [];
  const params = [];

  if (direccion) { where.push(FILTROS_PERMITIDOS.direccion); params.push(direccion); }
  if (from) { where.push(FILTROS_PERMITIDOS.from); params.push(from); }
  if (to) { where.push(FILTROS_PERMITIDOS.to); params.push(to); }
  if (cuit) { where.push(FILTROS_PERMITIDOS.cuit); params.push(cuit); }
  if (numero) { where.push(FILTROS_PERMITIDOS.numero); params.push(numero, numero); }

  const tiposArr = parseTipos(tipos);
  if (tiposArr.length) {
    where.push(`tipo_comprobante IN (${tiposArr.map(() => '?').join(',')})`);
    params.push(...tiposArr);
  }

  return { whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

/** Listado filtrable, ordenable y paginado, para la tabla de comprobantes. */
export async function listComprobantes({
  direccion, from, to, cuit, numero, tipos, page = 1, pageSize = 50, sortBy, sortDir,
}) {
  const { whereSql, params } = construirWhere({ direccion, from, to, cuit, numero, tipos });
  const limit = Math.min(Math.max(parseInt(pageSize, 10) || 50, 1), 200);
  const offset = (Math.max(parseInt(page, 10) || 1, 1) - 1) * limit;

  const columnaOrden = ORDEN_PERMITIDO[sortBy] || 'fecha_emision';
  const dirOrden = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const totalRow = await queryOne(
    `SELECT COUNT(*) AS n FROM arca_comprobantes ${whereSql}`,
    params
  );

  const rows = await query(
    `SELECT * FROM arca_comprobantes ${whereSql}
      ORDER BY ${columnaOrden} ${dirOrden}, id ${dirOrden}
      LIMIT ${limit} OFFSET ${offset}`,
    params
  );

  return { rows, total: Number(totalRow.n), page: Math.max(parseInt(page, 10) || 1, 1), pageSize: limit };
}

// Cada alícuota de IVA por separado, no sólo `total_iva`: "cuánto pagué de IVA
// al 21%" es una pregunta distinta de "cuánto pagué de IVA en total" cuando
// hay comprobantes mezclados a distintas tasas.
const CAMPOS_IMPUESTO = ['iva_2_5', 'iva_5', 'iva_10_5', 'iva_21', 'iva_27'];

/**
 * Totales del mismo filtro que `listComprobantes`, **separados por dirección**
 * y **con signo**: las notas de crédito restan (ver tiposComprobante.js) —
 * una NC emitida baja el débito fiscal y una recibida baja el crédito fiscal.
 * — sobre todo lo que matchea, no sólo la página visible. Nunca se suma
 * emitido con recibido: es débito fiscal contra crédito fiscal, mezclarlos en
 * un solo número no significa nada fiscalmente.
 */
export async function sumComprobantes({ direccion, from, to, cuit, numero, tipos }) {
  const { whereSql, params } = construirWhere({ direccion, from, to, cuit, numero, tipos });

  const rows = await query(
    `SELECT direccion, COUNT(*) AS cantidad, SUM(${conSigno('imp_total')}) AS total,
            ${CAMPOS_IMPUESTO.map((c) => `SUM(${conSigno(c)}) AS ${c}`).join(', ')}
       FROM arca_comprobantes ${whereSql}
      GROUP BY direccion`,
    params
  );

  const vacio = () => ({
    cantidad: 0, total: 0,
    impuestos: Object.fromEntries(CAMPOS_IMPUESTO.map((c) => [c, 0])),
  });
  const resultado = { emitido: vacio(), recibido: vacio() };
  for (const row of rows) {
    resultado[row.direccion] = {
      cantidad: Number(row.cantidad),
      total: Number(row.total) || 0,
      impuestos: Object.fromEntries(CAMPOS_IMPUESTO.map((c) => [c, Number(row[c]) || 0])),
    };
  }
  return resultado;
}
