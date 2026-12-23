/**
 * Cliente de la API. Por defecto la demo resuelve todo en el navegador
 * (src/demo/localApi.js, sin servidor ni base de datos). Con VITE_USE_API=1
 * habla con el backend propio (Express + MySQL, rutas /api).
 */
export const USE_LOCAL = import.meta.env.VITE_USE_API !== '1';

// En dev: proxy de Vite. En prod: /api si mismo dominio, o VITE_API_URL si backend en otro host.
const API_BASE = import.meta.env.VITE_API_URL || '/api';

function getToken() {
  return localStorage.getItem('gestion-demo-token');
}

// Lo registra AuthContext: cierra la sesión en la pantalla cuando el servidor deja de aceptar el token.
let onSessionExpired = null;
export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

async function request(method, path, body = null, options = {}) {
  if (USE_LOCAL) {
    const { handle } = await import('../demo/localApi.js');
    return handle(method, path, body, getToken());
  }

  const url = `${API_BASE}${path}`;
  // FormData (subida de archivos): el navegador pone el Content-Type con el boundary.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...options.headers };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const config = { method, headers, signal: options.signal };
  if (body && method !== 'GET') config.body = isForm ? body : JSON.stringify(body);
  const res = await fetch(url, config);
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Un 401 con token es sesión vencida; en el login es contraseña incorrecta. Si el token ya cambió, la
    // respuesta es de la sesión anterior y no tiene que cerrar la nueva.
    if (res.status === 401 && token && token === getToken() && path !== '/auth/login') onSessionExpired?.();
    // status y body viajan en el error para quien necesite distinguir (p. ej. 409 o errores por campo).
    const err = new Error(data.error || data.message || `Error ${res.status}`);
    err.status = res.status;
    err.body = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body, options) => request('POST', path, body, options),
  put: (path, body) => request('PUT', path, body),
  delete: (path) => request('DELETE', path)
};

export function setAuthToken(token) {
  if (token) localStorage.setItem('gestion-demo-token', token);
  else localStorage.removeItem('gestion-demo-token');
}
