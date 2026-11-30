/**
 * Big local store for heroes, books and coloring pages: IndexedDB (hundreds of MB) instead of
 * localStorage (~5 MB). A tiny key → value API so storage.ts can swap it for a fake in tests.
 */

export interface KvBackend {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete?(key: string): Promise<void>;
}

const DB_NAME = 'superhero-lab';
const STORE = 'kv';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Opens the browser's IndexedDB, or null when it is missing / blocked (old browser, some private modes). */
export async function openIndexedDb(): Promise<KvBackend | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    const db = await request(open);
    return {
      get: (key) => request(db.transaction(STORE).objectStore(STORE).get(key)),
      set: (key, value) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(value, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        }),
      delete: (key) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        }),
    };
  } catch {
    return null;
  }
}
