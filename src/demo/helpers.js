/** Lo que comparten las rutas de la API local. */
export class ApiError extends Error {
  constructor(status, body) {
    super(body.error);
    this.status = status;
    this.body = body;
  }
}

export const fail = (status, error, extra = {}) => {
  throw new ApiError(status, { error, ...extra });
};

export const num = (v) => parseFloat(v) || 0;
export const round2 = (n) => Math.round(n * 100) / 100;
export const sumBy = (rows, amountOf) => rows.reduce((total, row) => total + amountOf(row), 0);

/** Fecha y hora en UTC, como la devuelve MySQL. */
export const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export const byId = (list, id) => list.find((x) => String(x.id) === String(id));
export const inRange = (date, from, to) => (!from || date >= from) && (!to || date <= to);

/** Orden de más nuevo a más viejo por los campos indicados. */
export const newestFirst = (...fields) => (a, b) => {
  for (const f of fields) {
    if (a[f] !== b[f]) return a[f] < b[f] ? 1 : -1;
  }
  return b.id - a.id;
};

export function insert(db, table, row) {
  const id = (db.seq[table] = (db.seq[table] || 0) + 1);
  const saved = { id, created_at: now(), ...row };
  db[table].push(saved);
  return saved;
}

export function remove(db, table, id) {
  db[table] = db[table].filter((x) => String(x.id) !== String(id));
}

export const pick = (body, fields) => Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));
