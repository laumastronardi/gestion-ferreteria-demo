/**
 * Contrato de las claves de los PDFs del módulo en S3:
 *
 *   cuentas/<base>/<tipo>/<YYYY>/<MM>/<uuid v4>.pdf
 *
 * `<tipo>` es `presupuestos` o `facturas` (Etapa 2).
 *
 * `<base>` es el nombre de la base de datos (DB_NAME), igual que en las claves
 * de los backups: cada entorno (staging, prod) escribe en la carpeta de su
 * propia base, y la carpeta coincide con la info que se muestra en la app.
 *
 * La clave la genera SIEMPRE el servidor y nunca se reutiliza: el bucket no
 * tiene versionado y la app no borra ni pisa objetos de `cuentas/`, así que
 * una clave única por subida es lo que garantiza que un PDF no se pierda.
 * El nombre original del archivo se guarda aparte (budget_versions.pdf_name,
 * account_invoices.pdf_name).
 */

export const ACCOUNTS_PREFIX = 'cuentas/';

export const ACCOUNTS_KINDS = ['presupuestos', 'facturas'];

const FOLDER_RE = /^[A-Za-z0-9_]{1,64}$/;

const KEY_RE =
  /^cuentas\/([A-Za-z0-9_]{1,64})\/(presupuestos|facturas)\/(\d{4})\/(\d{2})\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.pdf$/;

/** Nombre de carpeta válido: el mismo alfabeto que admite el contrato de backups para el nombre de la base. */
export function isValidAccountsFolder(folder) {
  return typeof folder === 'string' && FOLDER_RE.test(folder);
}

export function isValidAccountsKind(kind) {
  return ACCOUNTS_KINDS.includes(kind);
}

/** Prefijo de un tipo de PDF de una base: `cuentas/<base>/<tipo>/`. */
export function kindPrefix(folder, kind) {
  if (!isValidAccountsFolder(folder)) throw new Error(`Carpeta de cuentas inválida: ${folder}`);
  if (!isValidAccountsKind(kind)) throw new Error(`Tipo de PDF de cuentas inválido: ${kind}`);
  return `${ACCOUNTS_PREFIX}${folder}/${kind}/`;
}

/** Prefijo de presupuestos de una base: `cuentas/<base>/presupuestos/`. */
export function budgetsPrefix(folder) {
  return kindPrefix(folder, 'presupuestos');
}

/** Genera una clave nueva para un PDF de tipo `kind` de la base `folder`, subido en `now` (UTC). */
export function buildAccountsKey(folder, kind = 'presupuestos', now = new Date(), uuid = globalThis.crypto.randomUUID()) {
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${kindPrefix(folder, kind)}${yyyy}/${mm}/${uuid}.pdf`;
}

/**
 * Parsea una clave de S3. Devuelve `null` si no respeta el contrato (prefijo
 * ajeno, path traversal, mes imposible, formato roto), si se pasa `folder` y
 * la clave es de otra base, o si se pasa `kind` y la clave es de otro tipo.
 * Sirve como validación de la clave que manda el cliente al guardar un
 * presupuesto o una factura.
 */
export function parseAccountsKey(key, folder, kind) {
  if (typeof key !== 'string' || key.length > 255) return null;
  const m = KEY_RE.exec(key);
  if (!m) return null;

  const [, keyFolder, keyKind, year, month, uuid] = m;
  if (folder !== undefined && keyFolder !== folder) return null;
  if (kind !== undefined && keyKind !== kind) return null;

  const monthNum = Number(month);
  if (monthNum < 1 || monthNum > 12) return null;

  return { key, folder: keyFolder, kind: keyKind, year: Number(year), month: monthNum, uuid };
}

export function isValidAccountsKey(key, folder, kind) {
  return parseAccountsKey(key, folder, kind) !== null;
}
