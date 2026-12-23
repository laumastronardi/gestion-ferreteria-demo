/**
 * Dónde guarda la demo: los datos en localStorage y las copias de seguridad en
 * IndexedDB. Si el navegador bloquea alguno (modo privado, por ejemplo), sigue
 * en memoria.
 */
const DB_KEY = 'gestion-demo-db-2';
const OLD_KEYS = ['gestion-demo-db']; // datos de versiones anteriores de la demo
let memory = null;

// Si se cambian los datos en otra pestaña, se vuelven a leer.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY) memory = null;
  });
}

/** Una sola copia en memoria: dos pedidos a la vez trabajan sobre los mismos datos. */
export function readDb() {
  if (memory) return memory;
  try {
    OLD_KEYS.forEach((key) => localStorage.removeItem(key));
    memory = JSON.parse(localStorage.getItem(DB_KEY));
  } catch {
    // sin acceso o dato roto: se arranca con los datos de ejemplo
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
    const open = indexedDB.open('gestion-demo-backups', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('files', mode);
      const req = run(tx.objectStore('files'));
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

export async function deleteFile(key) {
  files.delete(key);
  try {
    await withFiles('readwrite', (store) => store.delete(key));
  } catch {
    // no estaba guardado
  }
}
