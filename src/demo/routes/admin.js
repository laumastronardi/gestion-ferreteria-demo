/** Usuarios y copias de seguridad. */
import { byId, fail, now } from '../helpers.js';
import { deleteFile, loadFile, saveFile } from '../storage.js';

const MAX_BACKUPS = 5;

export const publicUser = ({ id, email, full_name, role, is_active, created_at }) => ({ id, email, full_name, role, is_active, created_at });

const editUser = (change) => ({ db, params: [id], body }) => {
  const user = byId(db.users, id) || fail(404, 'Usuario no encontrado');
  change(user, body);
  return { success: true, data: publicUser(user) };
};

export const adminRoutes = [
  ['GET', /^\/users$/, ({ db }) => ({ success: true, data: db.users.filter((u) => u.is_active).map(publicUser) })],
  // En la demo no se guarda ninguna contraseña, ni siquiera cifrada.
  ['PUT', /^\/users\/([\w-]+)\/password$/, editUser(() => {})],
  ['PUT', /^\/users\/([\w-]+)\/role$/, editUser((user, body) => { user.role = body.role; })],
  ['PUT', /^\/users\/([\w-]+)\/status$/, editUser((user, body) => { user.is_active = body.isActive ? 1 : 0; })],
  ['DELETE', /^\/users\/([\w-]+)$/, editUser((user) => { user.is_active = 0; })],
  ['POST', /^\/auth\/register$/, ({ db, body }) => {
    if (db.users.some((u) => u.email === body.email && u.is_active)) fail(400, 'Ya existe un usuario activo con ese email');
    const user = { id: crypto.randomUUID(), email: body.email, full_name: body.fullName, role: body.role || 'empleado', is_active: 1, created_at: now() };
    db.users.push(user);
    return { success: true, user: publicUser(user) };
  }],

  ['GET', /^\/backups$/, ({ db }) => ({ data: [...db.backups].reverse() })],
  ['POST', /^\/backups\/dispatch$/, async ({ db }) => {
    const { backups, ...data } = db;
    const createdAt = new Date().toISOString();
    const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const key = `gestion-demo-${createdAt.slice(0, 19).replace(/[:T]/g, '-')}.json`;
    db.backups.push({ key, fileName: key, createdAt, size: file.size, origen: 'manual' });
    await saveFile(key, file);
    await Promise.all(db.backups.splice(0, db.backups.length - MAX_BACKUPS).map((b) => deleteFile(b.key)));
    return { dispatched: true, requestedAt: createdAt };
  }],
  ['GET', /^\/backups\/download$/, async ({ q }) => {
    const file = (await loadFile(q.get('key'))) || fail(404, 'Ese backup ya no existe (pudo haber vencido)');
    return { url: URL.createObjectURL(file) };
  }],
];
