/**
 * Contrato del nombre de los objetos de backup en S3 — compartido con
 * `.github/workflows/db-backup.yml`, que es quien los escribe:
 *
 *   db-backups/<YYYY>/<MM>/<db>-<YYYYMMDDTHHMMSSZ>-<origen>.sql.gz
 *
 * El origen va en el nombre (y no solo en la metadata) porque ListObjectsV2
 * no devuelve metadata: así el listado no necesita un HeadObject por objeto.
 * El timestamp UTC compacto hace que el orden lexicográfico sea el cronológico.
 */

export const BACKUP_PREFIX = 'db-backups/';
export const ORIGENES = ['automatico', 'manual'];

const KEY_RE =
  /^db-backups\/(\d{4})\/(\d{2})\/([A-Za-z0-9_]+)-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z-(automatico|manual)\.sql\.gz$/;

/**
 * Parsea una clave de S3. Devuelve `null` si no respeta el contrato (clave
 * ajena al prefijo, path traversal, formato roto o carpeta que no coincide
 * con el timestamp), así que también sirve como validación de entrada.
 */
export function parseBackupKey(key) {
  if (typeof key !== 'string' || key.length > 256) return null;
  const m = KEY_RE.exec(key);
  if (!m) return null;

  const [, dirYear, dirMonth, database, y, mo, d, h, mi, s, origen] = m;
  if (dirYear !== y || dirMonth !== mo) return null;

  const createdAt = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  // Rechaza fechas imposibles (p. ej. mes 13 o 31/02), que Date normaliza en silencio.
  if (
    createdAt.getUTCFullYear() !== +y ||
    createdAt.getUTCMonth() !== +mo - 1 ||
    createdAt.getUTCDate() !== +d ||
    createdAt.getUTCHours() !== +h ||
    createdAt.getUTCMinutes() !== +mi ||
    createdAt.getUTCSeconds() !== +s
  ) {
    return null;
  }

  return {
    key,
    database,
    origen,
    createdAt: createdAt.toISOString(),
    fileName: key.slice(key.lastIndexOf('/') + 1),
  };
}

export function isValidBackupKey(key) {
  return parseBackupKey(key) !== null;
}
