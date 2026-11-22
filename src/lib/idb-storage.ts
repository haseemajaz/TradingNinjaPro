/**
 * IndexedDB key-value storage that cannot crash the app (v44, Bundle D).
 *
 * The account bundle is a single JSON blob that localStorage caps at
 * roughly 5 MB (the session enforces 4 MB); IndexedDB has no practical
 * per-value ceiling, so it is the account's primary store and localStorage
 * is kept as the boot mirror / migration source (design: V39-UPDATE).
 *
 * Same philosophy as safe-storage: this is a durability upgrade, never a
 * new failure mode. Every operation resolves — `null` / `false` on any
 * failure, including the browser having no IndexedDB at all (older
 * browsers, jsdom) — so callers fall back to localStorage behaviour
 * unchanged. A hung open (seen with some private-mode implementations)
 * resolves as unavailable after a short timeout rather than stalling boot.
 */

const DB_NAME = "tradingninjapro";
const STORE_NAME = "kv";
const OPEN_TIMEOUT_MS = 2_000;

let dbPromise: Promise<IDBDatabase | null> | undefined;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    let settled = false;
    const done = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      if (!db) dbPromise = undefined; // allow a later retry after a transient failure
      resolve(db);
    };
    const timer = setTimeout(() => done(null), OPEN_TIMEOUT_MS);
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = undefined;
        };
        done(db);
      };
      request.onerror = () => {
        clearTimeout(timer);
        done(null);
      };
      request.onblocked = () => {
        clearTimeout(timer);
        done(null);
      };
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
  return dbPromise;
}

async function runRead(key: string): Promise<unknown> {
  const db = await openDb();
  if (!db) return null;
  return new Promise<unknown>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// Writes resolve on transaction completion: a put/delete request's own
// result is the key / undefined, which cannot distinguish success.
async function runWrite(action: (store: IDBObjectStore) => void): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      action(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export const idbStorage = {
  /** The stored string, or null when missing / unavailable / unreadable. */
  async get(key: string): Promise<string | null> {
    const value = await runRead(key);
    return typeof value === "string" ? value : null;
  },
  /** True when the value was durably written. */
  set(key: string, value: string): Promise<boolean> {
    return runWrite((store) => void store.put(value, key));
  },
  /** True when the delete completed (whether or not the key existed). */
  remove(key: string): Promise<boolean> {
    return runWrite((store) => void store.delete(key));
  },
};
