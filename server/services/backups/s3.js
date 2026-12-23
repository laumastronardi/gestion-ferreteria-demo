import {
  S3Client,
  ListObjectsV2Command,
  HeadObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { BACKUP_PREFIX, parseBackupKey } from './keys.js';

/**
 * Acceso de SOLO LECTURA al bucket de backups (listar + firmar descargas).
 * La escritura la hace exclusivamente el workflow db-backup.yml con otra
 * identidad (rol OIDC): con estas credenciales no se puede pisar ni borrar
 * un backup. Prefijo BACKUP_ porque Vercel reserva los nombres AWS_*.
 */

export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;
const LIST_LIMIT = 200;

export class BackupConfigError extends Error {}

let cached = null;

function getConfig() {
  const bucket = process.env.BACKUP_S3_BUCKET;
  const region = process.env.BACKUP_AWS_REGION;
  const accessKeyId = process.env.BACKUP_AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.BACKUP_AWS_SECRET_ACCESS_KEY;

  const faltantes = Object.entries({
    BACKUP_S3_BUCKET: bucket,
    BACKUP_AWS_REGION: region,
    BACKUP_AWS_ACCESS_KEY_ID: accessKeyId,
    BACKUP_AWS_SECRET_ACCESS_KEY: secretAccessKey,
  })
    .filter(([, v]) => !v)
    .map(([k]) => k);

  if (faltantes.length) {
    throw new BackupConfigError(`Falta configurar en el servidor: ${faltantes.join(', ')}`);
  }

  if (!cached || cached.bucket !== bucket || cached.region !== region || cached.accessKeyId !== accessKeyId) {
    cached = {
      bucket,
      region,
      accessKeyId,
      client: new S3Client({ region, credentials: { accessKeyId, secretAccessKey } }),
    };
  }
  return cached;
}

/** Backups existentes, del más nuevo al más viejo. Ignora objetos fuera del contrato de nombre. */
export async function listBackups() {
  const { client, bucket } = getConfig();
  const backups = [];
  let ContinuationToken;

  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: BACKUP_PREFIX, ContinuationToken })
    );
    for (const obj of page.Contents || []) {
      const parsed = parseBackupKey(obj.Key);
      if (parsed) backups.push({ ...parsed, size: obj.Size ?? 0 });
    }
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);

  backups.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
  return backups.slice(0, LIST_LIMIT);
}

/**
 * URL firmada de descarga para una clave YA validada con parseBackupKey.
 * Devuelve null si el objeto no existe (p. ej. ya lo venció la lifecycle).
 */
export async function getDownloadUrl(key) {
  const { client, bucket } = getConfig();

  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  } catch (err) {
    if (err?.name === 'NotFound' || err?.$metadata?.httpStatusCode === 404) return null;
    throw err;
  }

  const fileName = key.slice(key.lastIndexOf('/') + 1);
  const url = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${fileName}"`,
    }),
    { expiresIn: DOWNLOAD_URL_TTL_SECONDS }
  );

  return { url, expiresAt: new Date(Date.now() + DOWNLOAD_URL_TTL_SECONDS * 1000).toISOString() };
}
