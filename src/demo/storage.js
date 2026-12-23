/**
 * Dónde guarda la demo: los datos en localStorage y los PDFs en IndexedDB.
 * Si el navegador bloquea alguno (modo privado, por ejemplo), sigue en memoria.
 */
const DB_KEY = 'gestion-demo-db';
let memory = null;

export function readDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // sin acceso o dato roto: se usa la copia en memoria
  }
  return memory;
}

export function writeDb(db) {
  memory = db;
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // sin espacio o bloqueado: queda en memoria hasta cerrar la página
  }
}

const files = new Map();

function withFiles(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('gestion-demo-files', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pdfs');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('pdfs', mode);
      const req = run(tx.objectStore('pdfs'));
      tx.oncomplete = () => {
        open.result.close();
        resolve(req.result);
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

export async function saveFile(key, blob) {
  files.set(key, blob);
  try {
    await withFiles('readwrite', (store) => store.put(blob, key));
  } catch {
    // queda en memoria
  }
}

export async function loadFile(key) {
  if (files.has(key)) return files.get(key);
  try {
    return (await withFiles('readonly', (store) => store.get(key))) || null;
  } catch {
    return null;
  }
}
