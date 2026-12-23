import { Router } from 'express';
import { authMiddleware, cronOrAuth, requireRole } from '../middleware/auth.js';
import { syncRange, getRecentRuns, recentRange, today } from '../services/clover/sync.js';
import { getConfig, getTenders, posnetLabel } from '../services/clover/client.js';
import { resolveTender } from '../services/clover/tenderMap.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_DAYS = 2;
const MAX_DAYS = 90;

/**
 * Rango a sincronizar.
 *
 * CLOVER_SYNC_START_DATE es un piso duro para todos, cron y usuario por igual.
 * Los días anteriores ya tienen la tarjeta y el QR cargados a mano: traerlos de
 * Clover no corregiría nada, duplicaría esas ventas, porque las filas 'manual' y
 * las 'clover' conviven sin pisarse. Para hacer un backfill hacia atrás hay que
 * mover la variable de entorno a propósito — no puede pasar de un click.
 *
 * La diferencia que queda entre cron y usuario es el rango libre: el cron sólo
 * puede pedir la ventana reciente vía `days`, mientras que desde la UI se elige
 * cualquier rango, siempre que arranque en el piso o después.
 */
function resolveRange(req, timezone) {
  const isCron = req.triggerSrc === 'cron';
  const { startDate, endDate } = req.query;
  const floor = process.env.CLOVER_SYNC_START_DATE;
  const hasFloor = floor && DATE_RE.test(floor);

  if (!isCron && (startDate || endDate)) {
    const from = startDate || endDate;
    const to = endDate || startDate;
    if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
      return { error: 'startDate y endDate deben tener formato YYYY-MM-DD' };
    }
    if (from > to) {
      return { error: 'startDate no puede ser posterior a endDate' };
    }
    if (hasFloor && from < floor) {
      return {
        error: `No se pueden sincronizar fechas anteriores al ${floor}: esos días ya ` +
               'tienen la tarjeta y el QR cargados a mano, y volver a traerlos duplicaría las ventas.',
      };
    }
    return { startDate: from, endDate: to };
  }

  if (isCron && (startDate || endDate)) {
    return { error: 'El disparador automático no puede especificar un rango: usá days' };
  }

  const days = Math.min(Math.max(parseInt(req.query.days, 10) || DEFAULT_DAYS, 1), MAX_DAYS);
  const range = recentRange(days, timezone);

  if (hasFloor) {
    if (range.endDate < floor) return { skip: `Nada que hacer: el rango termina antes de ${floor}` };
    if (range.startDate < floor) range.startDate = floor;
  }

  return range;
}

/**
 * Sincroniza las ventas de Clover. Acepta GET porque Vercel Cron dispara GET,
 * y la operación es idempotente por diseño.
 */
async function handleSync(req, res) {
  try {
    const { timezone } = getConfig();
    const range = resolveRange(req, timezone);

    if (range.error) return res.status(400).json({ error: range.error });
    if (range.skip) return res.json({ skipped: true, message: range.skip });

    const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true';
    const result = await syncRange({
      startDate: range.startDate,
      endDate: range.endDate,
      dryRun,
      triggerSrc: req.triggerSrc,
    });

    res.json(result);
  } catch (err) {
    console.error('[clover] sync falló:', err);
    sendError(res, err);
  }
}

/**
 * El cron entra con su secreto; un disparo manual, sólo si es admin. Sin esto
 * cualquier usuario logueado (también un empleado) podía sincronizar ventas.
 */
const adminRole = requireRole('admin');
function adminUnlessCron(req, res, next) {
  if (req.triggerSrc === 'cron') return next();
  return adminRole(req, res, next);
}

router.get('/sync', cronOrAuth, adminUnlessCron, handleSync);
router.post('/sync', cronOrAuth, adminUnlessCron, handleSync);

router.get('/status', authMiddleware, adminRole, async (req, res) => {
  try {
    const { merchants, baseUrl, timezone } = getConfig();
    const runs = await getRecentRuns(10);
    res.json({
      // Nunca la clave: sólo el número y el ID de comercio de cada posnet.
      posnets: merchants.map(m => ({ posnet: m.numero, label: posnetLabel(m), merchant_id: m.merchantId })),
      base_url: baseUrl,
      timezone,
      today: today(timezone),
      sync_start_date: process.env.CLOVER_SYNC_START_DATE || null,
      runs,
    });
  } catch (err) {
    sendError(res, err);
  }
});

/**
 * Tenders configurados hoy en cada posnet, contrastados con el mapeo versionado.
 * Sirve para detectar que se habilitó un medio de pago nuevo antes de que sus
 * ventas empiecen a caer en `otros`.
 */
router.get('/tenders', authMiddleware, adminRole, async (req, res) => {
  try {
    const { merchants } = getConfig();
    const porPosnet = await Promise.all(
      merchants.map(async m => (await getTenders(m)).map(t => ({ ...t, posnet: m.numero })))
    );
    const mapped = porPosnet.flat().map(t => {
      const { method, known } = resolveTender(t);
      return {
        posnet: t.posnet,
        id: t.id,
        label: t.label,
        label_key: t.labelKey || null,
        enabled: !!t.enabled,
        payment_method: method,
        known,
        ignored: method === null,
      };
    });
    res.json({
      tenders: mapped,
      unknown_enabled: mapped.filter(t => t.enabled && !t.known),
    });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
