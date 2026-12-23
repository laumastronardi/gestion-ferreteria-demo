import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../.env') });

import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import mysql from 'mysql2/promise';

const email = process.argv[2] || 'admin@ejemplo.com';
const password = process.argv[3] || 'admin123';
const fullName = process.argv[4] || 'Administrador';
const role = process.argv[5] || 'admin';

async function createUser() {
  const hashed = await bcrypt.hash(password, 10);
  const id = crypto.randomUUID();

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'gestion_demo'
  });

  await conn.execute(
    'INSERT INTO user_profiles (id, email, password, full_name, role, is_active) VALUES (?, ?, ?, ?, ?, 1)',
    [id, email, hashed, fullName, role]
  );
  await conn.end();
  console.log('Usuario creado:', email, '| Rol:', role);
}

createUser().catch(console.error);
