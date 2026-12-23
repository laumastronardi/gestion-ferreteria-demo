import { DEFAULT_TIMEZONE } from './aggregate.js';
import { DEMO_MERCHANTS, demoGet, isDemo } from './demo.js';

const PAGE_SIZE = 1000;              // máximo que acepta Clover
const MAX_SPAN_MS = 89 * 24 * 60 * 60 * 1000;  // los filtros de tiempo no pueden abarcar más de 90 días
const MAX_RETRIES = 4;
const TIMEOUT_MS = 30_000;           // un pedido colgado no puede trabar toda la sincronización
const MAX_POSNETS = 9;               // CLOVER_MERCHANT_ID_2 ... CLOVER_MERCHANT_ID_9

/**
 * Error que la API puede mostrarle al admin tal cual (`expose`, ver
 * server/middleware/errors.js): dice qué configurar o qué respondió Clover,
 * sin secretos. Las rutas de Clover son sólo para admin.
 */
function cloverError(message) {
  return Object.assign(new Error(message), { expose: true });
}

/**
 * Posnets configurados. Cada posnet es un comercio aparte en Clover, con su propio
 * ID y su propia clave de API: la clave de un comercio no sirve para otro.
 *
 * El primero usa CLOVER_MERCHANT_ID / CLOVER_API_TOKEN, como siempre. Los demás,
 * las mismas variables con _2, _3... Un posnet configurado a medias es un error y
 * no se saltea: importar sólo los otros dejaría los totales cortos sin que nadie
 * lo note.
 *
 * @returns {Array<{ numero: number, merchantId: string, token: string, tokenVar: string }>}
 */
export function parseMerchants(env) {
  if (!env.CLOVER_MERCHANT_ID || !env.CLOVER_API_TOKEN) {
    throw cloverError(
      'Faltan credenciales de Clover: definí CLOVER_MERCHANT_ID y CLOVER_API_TOKEN en el .env'
    );
  }

  const merchants = [
    { numero: 1, merchantId: env.CLOVER_MERCHANT_ID, token: env.CLOVER_API_TOKEN, tokenVar: 'CLOVER_API_TOKEN' },
  ];

  for (let n = 2; n <= MAX_POSNETS; n++) {
    const idVar = `CLOVER_MERCHANT_ID_${n}`;
    const tokenVar = `CLOVER_API_TOKEN_${n}`;
    const merchantId = env[idVar];
    const token = env[tokenVar];

    if (!merchantId && !token) continue;
    if (!merchantId || !token) {
      throw cloverError(
        `El posnet ${n} de Clover está configurado a medias: definí ${idVar} y ${tokenVar}, o sacá las dos`
      );
    }
    // El mismo comercio en dos posnets (un copiar y pegar mal en Vercel) traería
    // los mismos pagos dos veces y guardaría el doble de plata sin dar error.
    const repetido = merchants.find(m => m.merchantId === merchantId);
    if (repetido) {
      throw cloverError(
        `${idVar} repite el comercio del posnet ${repetido.numero} (${merchantId}): ` +
        'cada posnet tiene que ser un comercio distinto de Clover'
      );
    }
    merchants.push({ numero: n, merchantId, token, tokenVar });
  }

  // Un posnet más allá del máximo no se puede saltear en silencio, por lo mismo
  // que no se saltea uno configurado a medias.
  const fueraDeRango = Object.keys(env).find(key => {
    const match = key.match(/^CLOVER_(?:MERCHANT_ID|API_TOKEN)_(\d+)$/);
    return match && env[key] && (Number(match[1]) < 2 || Number(match[1]) > MAX_POSNETS);
  });
  if (fueraDeRango) {
    throw cloverError(`${fueraDeRango} no se usa: los posnets van del 2 al ${MAX_POSNETS}`);
  }

  return merchants;
}

export function getConfig() {
  return {
    merchants: isDemo() ? DEMO_MERCHANTS : parseMerchants(process.env),
    baseUrl: (process.env.CLOVER_BASE_URL || 'https://api.la.clover.com').replace(/\/+$/, ''),
    timezone: process.env.CLOVER_TIMEZONE || DEFAULT_TIMEZONE,
  };
}

/** Cómo se nombra un posnet en mensajes y pantallas. En Clover los dos se llaman igual. */
export const posnetLabel = (merchant) => `Posnet ${merchant.numero}`;

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * GET contra la API de Clover para un posnet, con reintentos ante rate limit y
 * errores transitorios. Los 4xx que no son 429 no se reintentan: son de
 * configuración (token, permisos, merchant equivocado) y reintentar sólo demora
 * el diagnóstico.
 *
 * Los errores llevan adelante el nombre del posnet, para saber cuál falló.
 */
async function cloverGet(merchant, pathname, params = {}) {
  if (isDemo()) return demoGet(merchant, pathname, params);

  const { baseUrl } = getConfig();
  const { merchantId, token } = merchant;
  const prefix = `${posnetLabel(merchant)} (${merchantId})`;
  const url = new URL(`${baseUrl}/v3/merchants/${merchantId}${pathname}`);

  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach(v => url.searchParams.append(key, v));
    else if (value !== undefined && value !== null) url.searchParams.set(key, value);
  }

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) await sleep(500 * 2 ** (attempt - 1));

    let res;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      lastError = cloverError(`${prefix}: Clover inaccesible: ${err.message}`);
      continue;
    }

    if (res.ok) return res.json();

    const body = await res.text().catch(() => '');
    const message = `${prefix}: Clover ${res.status} en ${pathname || '/'}: ${body.slice(0, 200)}`;

    if (res.status === 429 || res.status >= 500) {
      lastError = cloverError(message);
      continue;
    }
    if (res.status === 401) {
      throw cloverError(
        `${message}\nRevisá ${merchant.tokenVar}: tiene que ser una clave creada en el panel de Clover ` +
        'de ese mismo comercio, con permisos de lectura (Payments, Orders, Merchant).'
      );
    }
    throw cloverError(message);
  }

  throw lastError;
}

/** Datos del comercio. Sirve de health check de las credenciales. */
export async function getMerchant(merchant) {
  return cloverGet(merchant, '');
}

/** Tenders configurados en el posnet (medios de pago). */
export async function getTenders(merchant) {
  const data = await cloverGet(merchant, '/tenders');
  return data.elements || [];
}

/**
 * Todos los pagos de un rango, ya con tender, cardTransaction y refunds expandidos.
 *
 * Resuelve dos límites de la API: los filtros de tiempo no pueden abarcar más de
 * 90 días (se parte en tramos, necesario para los backfills manuales largos) y
 * cada página trae como mucho 1000 registros (se pagina por offset).
 *
 * @param {object} merchant - un posnet de getConfig().merchants
 * @param {object} opts
 * @param {number} opts.startMs - epoch ms inclusive
 * @param {number} opts.endMs   - epoch ms inclusive
 * @param {(info: {fetched: number}) => void} [opts.onProgress]
 */
export async function getPayments(merchant, { startMs, endMs, onProgress }) {
  const all = [];

  for (let chunkStart = startMs; chunkStart <= endMs; chunkStart += MAX_SPAN_MS + 1) {
    const chunkEnd = Math.min(chunkStart + MAX_SPAN_MS, endMs);

    for (let offset = 0; ; offset += PAGE_SIZE) {
      const data = await cloverGet(merchant, '/payments', {
        filter: [`createdTime>=${chunkStart}`, `createdTime<=${chunkEnd}`],
        expand: 'tender,cardTransaction,refunds',
        limit: PAGE_SIZE,
        offset,
      });

      const page = data.elements || [];
      all.push(...page);
      if (onProgress) onProgress({ fetched: all.length });

      if (page.length < PAGE_SIZE) break;
    }
  }

  return all;
}

/**
 * Los pagos de un rango en todos los posnets, cada uno marcado con `posnet` (su número).
 *
 * Todo o nada: si un posnet falla, falla todo. Devolver sólo los que respondieron
 * haría que se guarden totales cortos como si fueran los del día.
 */
export async function getPaymentsAllPosnets({ startMs, endMs, onProgress }) {
  const { merchants } = getConfig();

  // El progreso que se informa es la suma de lo descargado en todos los posnets.
  const descargados = {};
  const progressFor = (m) => onProgress && (({ fetched }) => {
    descargados[m.numero] = fetched;
    onProgress({ fetched: Object.values(descargados).reduce((a, b) => a + b, 0) });
  });

  const porPosnet = await Promise.all(
    merchants.map(async (m) => {
      const payments = await getPayments(m, { startMs, endMs, onProgress: progressFor(m) });
      return payments.map(p => ({ ...p, posnet: m.numero }));
    })
  );

  return porPosnet.flat();
}
