import { S3Client, HeadObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { MAX_PDF_BYTES } from '../accounts/validate.js';
import { isValidAccountsFolder } from '../accounts/keys.js';

/**
 * Acceso a los PDFs del módulo de cuentas corrientes, bajo el prefijo
 * `cuentas/` del bucket de backups. Usa una identidad IAM PROPIA
 * (`ACCOUNTS_AWS_*`, usuario app-accounts-files) con Put/Get acotado a
 * `cuentas/*` y sin DeleteObject; NO reutiliza el cliente de
 * services/backups/s3.js, que es de solo lectura por diseño.
 *
 * El bucket y la región se comparten con los backups (BACKUP_S3_BUCKET,
 * BACKUP_AWS_REGION). La carpeta es `cuentas/<DB_NAME>/`: cada entorno escribe
 * en la de la base a la que está conectado.
 */

export const UPLOAD_URL_TTL_SECONDS = 10 * 60;
export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;
export const PDF_CONTENT_TYPE = 'application/pdf';

export class AccountsStorageConfigError extends Error {}

let cached = null;

function getConfig() {
  const bucket = process.env.BACKUP_S3_BUCKET;
  const region = process.env.BACKUP_AWS_REGION;
  const accessKeyId = process.env.ACCOUNTS_AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.ACCOUNTS_AWS_SECRET_ACCESS_KEY;

  const faltantes = Object.entries({
    BACKUP_S3_BUCKET: bucket,
    BACKUP_AWS_REGION: region,
    ACCOUNTS_AWS_ACCESS_KEY_ID: accessKeyId,
    ACCOUNTS_AWS_SECRET_ACCESS_KEY: secretAccessKey,
  })
    .filter(([, v]) => !v)
    .map(([k]) => k);

  if (faltantes.length) {
    throw new AccountsStorageConfigError(
      `Falta configurar en el servidor el almacenamiento de PDFs: ${faltantes.join(', ')}`
    );
  }
  if (bucket.startsWith('arn:')) {
    throw new AccountsStorageConfigError(
      'BACKUP_S3_BUCKET tiene que ser el nombre del bucket, no el ARN (sin "arn:aws:s3:::")'
    );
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

/**
 * Carpeta de la base actual dentro de `cuentas/`. Mismo default que
 * db/connection.js, así coincide siempre con la base a la que se conecta la app.
 */
export function getAccountsFolder() {
  const folder = process.env.DB_NAME || 'gestion_demo';
  if (!isValidAccountsFolder(folder)) {
    throw new AccountsStorageConfigError(
      `DB_NAME "${folder}" no sirve como carpeta de PDFs (solo letras, números y _)`
    );
  }
  return folder;
}

/**
 * Presigned POST para que el navegador suba el PDF directo a S3 (evita el
 * tope de 4.5 MB del body en Vercel). S3 impone la clave exacta, el
 * Content-Type y el rango de tamaño: aunque el cliente mienta en el pedido,
 * no puede subir otra cosa.
 */
export async function createUploadPost(key) {
  const { client, bucket } = getConfig();
  const { url, fields } = await createPresignedPost(client, {
    Bucket: bucket,
    Key: key,
    Conditions: [
      ['content-length-range', 1, MAX_PDF_BYTES],
      ['eq', '$Content-Type', PDF_CONTENT_TYPE],
    ],
    Fields: { 'Content-Type': PDF_CONTENT_TYPE },
    Expires: UPLOAD_URL_TTL_SECONDS,
  });
  return { url, fields, key, expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000).toISOString() };
}

/**
 * Metadatos del objeto subido, o null si no existe. Se usa antes de crear
 * la operación para confirmar que el PDF realmente llegó a S3.
 */
export async function headPdf(key) {
  const { client, bucket } = getConfig();
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { size: Number(head.ContentLength ?? 0), contentType: head.ContentType || '' };
  } catch (err) {
    // La identidad no tiene s3:ListBucket a propósito: para una clave
    // inexistente S3 responde 403 en vez de 404. Las dos significan "no llegó".
    const status = err?.$metadata?.httpStatusCode;
    if (err?.name === 'NotFound' || status === 404 || status === 403) return null;
    throw err;
  }
}

/** El PDF completo como Buffer (para adjuntarlo en un mail). */
export async function getPdfBuffer(key) {
  const { client, bucket } = getConfig();
  const obj = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return Buffer.from(await obj.Body.transformToByteArray());
}

/** URL firmada de 5 minutos para abrir el PDF en el navegador (inline). */
export async function getPdfViewUrl(key, fileName) {
  const { client, bucket } = getConfig();
  // El nombre original lo eligió el usuario: se limpia antes de meterlo en un header.
  const safeName = String(fileName || key.slice(key.lastIndexOf('/') + 1))
    .replace(/[^\w.\- ]+/g, '_')
    .slice(0, 150);
  const url = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: `inline; filename="${safeName}"`,
      ResponseContentType: PDF_CONTENT_TYPE,
    }),
    { expiresIn: DOWNLOAD_URL_TTL_SECONDS }
  );
  return { url, expiresAt: new Date(Date.now() + DOWNLOAD_URL_TTL_SECONDS * 1000).toISOString() };
}
