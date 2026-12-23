import { api } from '../../api/client.js';

/** Backups existentes en S3, del más nuevo al más viejo: [{ key, createdAt, size, origen, fileName }]. */
export async function listBackups() {
  const res = await api.get('/backups');
  return res.data || [];
}

/** Dispara un backup manual. Resuelve con { dispatched, requestedAt }; el backup aparece minutos después. */
export async function dispatchBackup() {
  return api.post('/backups/dispatch');
}

/** URL firmada de descarga (vence en minutos): { url, expiresAt }. */
export async function getBackupDownloadUrl(key) {
  return api.get(`/backups/download?key=${encodeURIComponent(key)}`);
}
