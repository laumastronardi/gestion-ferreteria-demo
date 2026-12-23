/**
 * Carga .env de la raíz ANTES de cualquier otro import.
 * En ES modules los imports se ejecutan en orden, así que este debe ser el primero.
 */
import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../.env') });
