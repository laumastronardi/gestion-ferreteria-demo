// Descarga de pantallas y librerías recién cuando se usan, aguantando una publicación nueva: los archivos cambian
// de nombre en cada deploy, así que una pestaña abierta desde antes pide uno que ya no existe.
import { lazy } from 'react';

const KEY = 'gestion-demo-recarga-por-version';
const ESPERA_MS = 60_000;

/**
 * Para pantallas: si no se puede bajar, recarga la página, que trae la versión nueva. Una sola vez por minuto,
 * para no quedar en un bucle. Si no, el error sale marcado para ScreenErrorBoundary.
 */
export async function importOrReload(load, reload = () => window.location.reload()) {
  try {
    return await load();
  } catch (err) {
    const ultima = Number(sessionStorage.getItem(KEY)) || 0;
    // Sin conexión, recargar solo empeora: dejaría la página de error del navegador.
    if (!navigator.onLine || Date.now() - ultima < ESPERA_MS) throw Object.assign(err, { noSePudoBajar: true });
    sessionStorage.setItem(KEY, String(Date.now()));
    reload();
    return new Promise(() => {}); // queda "cargando" hasta que la página se recarga
  }
}

/** Para librerías que se usan con una pantalla abierta: no recarga sola, porque se perdería lo que no se guardó. */
export async function importOrExplain(load) {
  try {
    return await load();
  } catch (err) {
    throw Object.assign(err, {
      userMessage: 'No se pudo preparar el Excel. Fijate si tenés conexión, guardá lo que tengas pendiente, '
        + 'volvé a cargar la página y probá de nuevo.',
    });
  }
}

export const lazyWithReload = (load) => lazy(() => importOrReload(load));
