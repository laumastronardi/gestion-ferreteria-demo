import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'gestion_demo',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
});

/**
 * Convierte parámetros a formato seguro para MySQL 8.0.22+.
 * Evita el error "Incorrect arguments to mysqld_stmt_execute" que ocurre
 * con prepared statements cuando se pasan números u otros tipos directamente.
 */
function sanitizeParams(params) {
  return params.map(p => (p == null ? null : String(p)));
}

export async function query(sql, params = []) {
  const safeParams = params.length ? sanitizeParams(params) : params;
  const [rows] = await pool.execute(sql, safeParams);
  return rows;
}

export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

export { pool };
