/**
 * La API de la demo, resuelta en el navegador.
 *
 * Responde las mismas rutas y con el mismo formato que server/routes, y comparte
 * con el servidor las reglas de negocio puras (agrupado de ventas de Clover,
 * total de los recibos, notas de crédito, cobertura fiscal). Lo único que cambia
 * es dónde se guarda: storage.js en lugar de MySQL y S3.
 */
import { fail } from './helpers.js';
import { adminRoutes, publicUser } from './routes/admin.js';
import { employeeRoutes } from './routes/employees.js';
import { expenseRoutes } from './routes/expenses.js';
import { fiscalRoutes } from './routes/fiscal.js';
import { salesRoutes } from './routes/sales.js';
import { supplierRoutes } from './routes/suppliers.js';
import { buildSeed } from './buildSeed.js';
import { readDb, writeDb } from './storage.js';

// El empleado solo opera compras; el resto es del administrador.
const ADMIN_ONLY = [...employeeRoutes, ...salesRoutes, ...expenseRoutes, ...fiscalRoutes, ...adminRoutes];

function getDb() {
  const db = readDb();
  if (db) return db;
  resetDemo();
  return readDb();
}

/** Borra los cambios y vuelve a los datos de ejemplo. */
export function resetDemo() {
  writeDb(buildSeed());
}

/** Punto de entrada: mismo contrato que un pedido HTTP a /api. */
export async function handle(method, path, body, token) {
  const [route, search = ''] = path.split('?');
  const db = getDb();

  if (method === 'POST' && route === '/auth/login') {
    const user = db.users.find((u) => u.email === body?.email && u.is_active) || fail(401, 'Credenciales inválidas');
    return { success: true, token: `demo:${user.id}`, user: { id: user.id, email: user.email }, userProfile: publicUser(user) };
  }

  const user = db.users.find((u) => token === `demo:${u.id}` && u.is_active) || fail(401, 'Tu sesión venció. Ingresá de nuevo.');
  const match = (routes) => routes.find(([m, re]) => m === method && re.test(route));
  const adminRoute = match(ADMIN_ONLY);
  if (adminRoute && user.role !== 'admin') fail(403, 'No tenés permisos para acceder a este recurso');
  const found = adminRoute || match(supplierRoutes) || fail(404, 'Ruta inexistente');

  const result = await found[2]({ db, body: body || {}, user, q: new URLSearchParams(search), params: found[1].exec(route).slice(1) });
  if (method !== 'GET' || route.endsWith('/find-or-create')) writeDb(db);
  // Copia: quien recibe la respuesta no puede modificar los datos guardados.
  return JSON.parse(JSON.stringify(result));
}
