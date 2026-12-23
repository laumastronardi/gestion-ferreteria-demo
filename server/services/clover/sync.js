import { pool } from '../../db/connection.js';
import { getConfig, getPaymentsAllPosnets } from './client.js';
import { aggregateDailyTotals, dayRangeToMs, toLocalDate } from './aggregate.js';

/** Fecha de hoy en la zona del comercio, como 'YYYY-MM-DD'. */
export function today(timezone) {
  return toLocalDate(Date.now(), timezone);
}

/** Rango por defecto del cron: los últimos `days` días, hoy incluido. */
export function recentRange(days, timezone) {
  const endDate = today(timezone);
  const startMs = Date.now() - (days - 1) * 24 * 60 * 60 * 1000;
  return { startDate: toLocalDate(startMs, timezone), endDate };
}

/**
 * Sincroniza un rango de fechas: trae los pagos de todos los posnets de Clover,
 * los agrupa por (fecha, método, tarjeta) y deja daily_sales reflejando exactamente eso.
 *
 * Si un posnet falla, no se guarda nada: getPaymentsAllPosnets es todo o nada.
 *
 * Es idempotente. Correrlo dos veces sobre el mismo rango no duplica nada:
 * el UNIQUE sobre external_ref convierte el INSERT en un UPDATE del monto.
 *
 * @param {object} opts
 * @param {string} opts.startDate - 'YYYY-MM-DD' inclusive
 * @param {string} opts.endDate   - 'YYYY-MM-DD' inclusive
 * @param {boolean} [opts.dryRun] - calcula y devuelve los totales sin escribir
 * @param {'cron'|'manual'} [opts.triggerSrc]
 */
export async function syncRange({ startDate, endDate, dryRun = false, triggerSrc = 'manual' }) {
  const { timezone } = getConfig();
  const { startMs, endMs } = dayRangeToMs(startDate, endDate, timezone);

  const started = Date.now();
  let result;

  try {
    const payments = await getPaymentsAllPosnets({ startMs, endMs });
    const { buckets, stats, unmapped } = aggregateDailyTotals(payments, { timezone });
    const manualOverlap = await findManualOverlap(startDate, endDate);

    if (!dryRun) await persist(buckets, startDate, endDate);

    result = {
      status: dryRun ? 'dry_run' : 'ok',
      range_start: startDate,
      range_end: endDate,
      trigger_src: triggerSrc,
      payments_count: stats.received,
      buckets_count: buckets.length,
      total_amount: stats.total_amount,
      stats,
      unmapped,
      manual_overlap: manualOverlap,
      buckets,
      duration_ms: Date.now() - started,
    };
  } catch (err) {
    await logRun({
      status: 'error',
      range_start: startDate,
      range_end: endDate,
      trigger_src: triggerSrc,
      payments_count: 0,
      buckets_count: 0,
      total_amount: 0,
      unmapped: [],
      error: err.message,
    });
    throw err;
  }

  // Una consulta (dry run) no cambia nada, así que no deja registro: si no, cada
  // vez que alguien abre la pantalla a mirar se ensuciaría el historial con
  // filas que no corresponden a ninguna modificación. Los errores sí quedan
  // registrados aunque hayan ocurrido consultando — eso sí hay que poder verlo.
  if (!dryRun) await logRun({ ...result, error: null });

  return result;
}

/**
 * Ventas de tarjeta/QR ya cargadas a mano en el rango.
 *
 * Importa sobre todo en el backfill manual hacia atrás: las filas 'manual' y las
 * 'clover' no chocan entre sí (external_ref NULL vs. con valor), así que
 * sincronizar un día que ya se cargó a mano duplicaría esas ventas. No se borra
 * nada por las dudas —podrían ser ventas legítimas que no pasaron por la
 * terminal— pero se devuelve el detalle para avisarlo en la UI.
 *
 * El efectivo queda afuera: nunca pasa por Clover, así que jamás se superpone.
 */
async function findManualOverlap(startDate, endDate) {
  const [rows] = await pool.query(
    `SELECT date, payment_method, IFNULL(card_type, '') AS card_type,
            COUNT(*) AS rows_count, SUM(amount) AS amount
       FROM daily_sales
      WHERE source = 'manual'
        AND date BETWEEN ? AND ?
        AND payment_method <> 'efectivo'
      GROUP BY date, payment_method, card_type
      ORDER BY date`,
    [startDate, endDate]
  );
  return rows.map(r => ({
    date: r.date,
    payment_method: r.payment_method,
    card_type: r.card_type || null,
    rows_count: Number(r.rows_count),
    amount: Number(r.amount),
  }));
}

/**
 * Deja las filas de Clover del rango exactamente iguales a `buckets`, en una
 * transacción.
 *
 * El DELETE previo cubre el caso en que un total desaparece —por ejemplo si se
 * anularon todas las ventas con crédito de un día—: sin él quedaría la fila vieja
 * con el monto anterior. Sólo toca filas con source='clover' dentro del rango, así
 * que lo cargado a mano queda intacto.
 */
async function persist(buckets, startDate, endDate) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const refs = buckets.map(b => b.external_ref);
    if (refs.length) {
      await conn.query(
        `DELETE FROM daily_sales
          WHERE source = 'clover' AND date BETWEEN ? AND ?
            AND external_ref NOT IN (?)`,
        [startDate, endDate, refs]
      );
    } else {
      await conn.query(
        `DELETE FROM daily_sales WHERE source = 'clover' AND date BETWEEN ? AND ?`,
        [startDate, endDate]
      );
    }

    for (const b of buckets) {
      await conn.query(
        `INSERT INTO daily_sales (date, amount, payment_method, card_type, source, external_ref)
         VALUES (?, ?, ?, ?, 'clover', ?)
         ON DUPLICATE KEY UPDATE amount = VALUES(amount),
                                 payment_method = VALUES(payment_method),
                                 card_type = VALUES(card_type)`,
        [b.date, b.amount, b.payment_method, b.card_type, b.external_ref]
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

async function logRun(run) {
  try {
    await pool.query(
      `INSERT INTO clover_sync_runs
         (range_start, range_end, status, trigger_src, payments_count, buckets_count,
          total_amount, unmapped, error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        run.range_start, run.range_end, run.status, run.trigger_src,
        run.payments_count, run.buckets_count, run.total_amount,
        run.unmapped?.length ? JSON.stringify(run.unmapped) : null,
        run.error || null,
      ]
    );
  } catch (err) {
    // el log no puede voltear una sincronización que salió bien
    console.error('No se pudo registrar la corrida en clover_sync_runs:', err.message);
  }
}

/**
 * Últimas corridas que modificaron datos, para el panel de la UI.
 *
 * Excluye las consultas: además de no registrarse más, quedaron las viejas en la
 * tabla y no aportan nada al historial. Lo que interesa es qué se guardó y qué falló.
 */
export async function getRecentRuns(limit = 10) {
  const [rows] = await pool.query(
    `SELECT id, range_start, range_end, status, trigger_src, payments_count,
            buckets_count, total_amount, unmapped, error, created_at
       FROM clover_sync_runs
      WHERE status <> 'dry_run'
      ORDER BY id DESC
      LIMIT ?`,
    [limit]
  );
  return rows.map(r => ({
    ...r,
    unmapped: typeof r.unmapped === 'string' ? JSON.parse(r.unmapped) : r.unmapped,
  }));
}
