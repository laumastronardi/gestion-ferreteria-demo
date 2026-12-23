import { Router } from 'express';
import { reportError } from '../services/monitoring/sentry.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { parseBackupKey } from '../services/backups/keys.js';
import { listBackups, getDownloadUrl, BackupConfigError } from '../services/backups/s3.js';

const router = Router();

const WORKFLOW_FILE = 'db-backup.yml';

// Un backup es la base entera (clientes, CUIT, hashes de contraseñas):
// el rol se verifica en el servidor, no alcanza con ocultar la vista.
router.use(authMiddleware, requireRole('admin'));

function handleError(res, err, contexto) {
  if (err instanceof BackupConfigError) {
    return res.status(500).json({ error: err.message, code: 'BACKUP_CONFIG' });
  }
  console.error(`Backups: error ${contexto}:`, err);
  reportError(err, res.req);
  return res.status(500).json({ error: `No se pudo ${contexto}` });
}

/** Dispara el workflow de backup a demanda. El backup aparece en el listado cuando el job termina. */
router.post('/dispatch', async (req, res) => {
  try {
    const token = process.env.GITHUB_DISPATCH_TOKEN;
    const repo = process.env.GITHUB_REPO;
    if (!token || !repo) {
      return res.status(500).json({
        error: 'Falta configurar en el servidor: GITHUB_DISPATCH_TOKEN y/o GITHUB_REPO',
        code: 'BACKUP_CONFIG',
      });
    }

    const ref = process.env.GITHUB_DISPATCH_REF || 'main';
    const ghRes = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref,
          inputs: { origen: 'manual', requested_by: req.user.email || req.user.id },
        }),
      }
    );

    if (ghRes.status !== 204) {
      const texto = await ghRes.text();
      console.error(`Backups: GitHub respondió ${ghRes.status}: ${texto.slice(0, 300)}`);
      return res.status(502).json({ error: `GitHub rechazó el disparo del backup (HTTP ${ghRes.status})` });
    }

    res.status(202).json({ dispatched: true, requestedAt: new Date().toISOString() });
  } catch (err) {
    handleError(res, err, 'iniciar el backup');
  }
});

router.get('/', async (req, res) => {
  try {
    res.json({ data: await listBackups() });
  } catch (err) {
    handleError(res, err, 'listar los backups');
  }
});

/** La clave viaja como query param porque contiene "/". */
router.get('/download', async (req, res) => {
  try {
    const key = req.query.key;
    if (!parseBackupKey(key)) {
      return res.status(400).json({ error: 'Identificador de backup inválido' });
    }

    const result = await getDownloadUrl(key);
    if (!result) {
      return res.status(404).json({ error: 'Ese backup ya no existe (pudo haber vencido)' });
    }

    res.json(result);
  } catch (err) {
    handleError(res, err, 'generar el enlace de descarga');
  }
});

export default router;
