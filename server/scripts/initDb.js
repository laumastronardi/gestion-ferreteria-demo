import '../loadEnv.js';
import mysql from 'mysql2/promise';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function init() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });
  let schema = readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8');
  const dbName = process.env.DB_NAME || 'gestion_demo';
  schema = schema.replace(/gestion_demo/g, dbName);
  await conn.query(schema);
  await conn.end();
  console.log(`Base de datos "${dbName}" inicializada correctamente.`);
}

init().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
