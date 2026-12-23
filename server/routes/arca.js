import { Router } from 'express';
import { authMiddleware, workerOnly, requireRole } from '../middleware/auth.js';
import { validatePayload } from '../services/arca/validate.js';
import {
  upsertComprobantes, createRun, appendRunCounts, finishRun, failRun,
  getStatus, listComprobantes, sumComprobantes,
} from '../services/arca/store.js';
import { sendError } from '../middleware/errors.js';

const router = Router();

/**
 * Único endpoint de escritura. Lo llama un proceso aparte (no incluido en este repo) varias
 * veces por corrida con tres formas de body distintas — ver
 * server/services/arca/validate.js para el contrato completo:
 *   - lote:  crea la corrida (sin runId) o le agrega comprobantes de un
 *     tramo+dirección (con runId).
 *   - final: cierra la corrida en éxito.
 *   - error: cierra la corrida en error, o la crea ya cerrada en error si
 *     falló antes del primer lote (p. ej. falló el login).
 *
 * Protegido por `workerOnly` con su propio secreto — nunca `cronOrAuth`: acá un secreto filtrado no dispara un sync, deja
 * escribir datos fiscales arbitrarios.
 */
router.post('/comprobantes', workerOnly, async (req, res) => {
  try {
    const resultado = validatePayload(req.body);
    if (!resultado.ok) return res.status(400).json({ error: resultado.error });

    const body = req.body;

    if (resultado.kind === 'error') {
      const runId = await failRun({
        runId: body.runId,
        range: body.range,
        triggerSrc: body.triggerSrc,
        error: body.error,
      });
      return res.json({ runId });
    }

    if (resultado.kind === 'final') {
      await finishRun(body.runId, { tramosCount: body.tramosCount });
      return res.json({ runId: body.runId });
    }

    let runId = body.runId;
    if (runId === undefined) {
      runId = await createRun({ range: body.range, triggerSrc: body.triggerSrc });
    }

    await upsertComprobantes(body.direccion, body.comprobantes);
    const monto = body.comprobantes.reduce((acc, c) => acc + (c.imp_total || 0), 0);
    await appendRunCounts(runId, { direccion: body.direccion, count: body.comprobantes.length, amount: monto });

    res.json({ runId, count: body.comprobantes.length });
  } catch (err) {
    console.error('[arca] POST /comprobantes falló:', err);
    sendError(res, err);
  }
});

/**
 * Lectura de comprobantes y de estado, con chequeo de rol en el servidor. `FISCAL_VIEW` sólo está habilitado para `admin`
 * (src/constants/roles.js), así que alcanza con chequear el rol.
 */
router.get('/comprobantes', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const { direccion, from, to, cuit, numero, page, pageSize, sortBy, sortDir, tipos } = req.query;
    const resultado = await listComprobantes({ direccion, from, to, cuit, numero, page, pageSize, sortBy, sortDir, tipos });
    res.json(resultado);
  } catch (err) {
    sendError(res, err);
  }
});

/** Totales del mismo filtro que /comprobantes — sobre todo lo que matchea, no sólo la página visible. */
router.get('/comprobantes/totales', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const { direccion, from, to, cuit, numero, tipos } = req.query;
    const resultado = await sumComprobantes({ direccion, from, to, cuit, numero, tipos });
    res.json(resultado);
  } catch (err) {
    sendError(res, err);
  }
});

router.get('/status', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const status = await getStatus(10);
    res.json(status);
  } catch (err) {
    sendError(res, err);
  }
});

/**
 * Dispara el workflow de Actions en vez de correr la ingesta en la misma
 * request: Playwright no entra en la función serverless. El panel pasa a
 * "corrida solicitada" y descubre el resultado cuando aparece la fila en el
 * log.
 *
 * Acepta un rango opcional `{ from, to }` (YYYY-MM-DD, máximo 365 días —
 * mismo tope que el portal acepta por consulta) para disparar un backfill
 * puntual desde la UI; sin rango, el workflow usa su ventana por defecto
 * (`ARCA_DAYS`, la corrida semanal normal).
 */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RANGO_MAX_DIAS = 365;

router.post('/dispatch', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const token = process.env.GITHUB_DISPATCH_TOKEN;
    const repo = process.env.GITHUB_REPO;
    if (!token || !repo) {
      return res.status(500).json({ error: 'GITHUB_DISPATCH_TOKEN y/o GITHUB_REPO no están configurados' });
    }

    const { from, to } = req.body || {};
    const inputs = {};
    if (from || to) {
      if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
        return res.status(400).json({ error: 'from/to deben tener formato YYYY-MM-DD, y mandarse juntos' });
      }
      if (from > to) {
        return res.status(400).json({ error: 'from no puede ser posterior a to' });
      }
      const dias = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
      if (dias > RANGO_MAX_DIAS) {
        return res.status(400).json({ error: `El rango no puede superar los ${RANGO_MAX_DIAS} días (pediste ${dias}).` });
      }
      inputs.from = from;
      inputs.to = to;
    }

    const ref = process.env.GITHUB_DISPATCH_REF || 'main';
    const ghRes = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/arca-comprobantes.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref, inputs }),
      }
    );

    if (ghRes.status !== 204) {
      const texto = await ghRes.text();
      return res.status(502).json({ error: `GitHub respondió ${ghRes.status}: ${texto.slice(0, 300)}` });
    }

    res.status(202).json({ dispatched: true });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
