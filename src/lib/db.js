// Local persistence: one IndexedDB record holds the whole app state, either as plain
// JSON or as an encrypted record when the passcode lock is on (see vault.js).
// Falls back to localStorage when IndexedDB is unavailable. Nothing here leaves the device.

const DB_NAME = 'coinkeep';
const STORE = 'kv';
const KEY = 'state';
const LS_KEY = 'coinkeep.state';

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('no indexedDB'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    }).catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

function run(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(req?.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || new Error('Transaction aborted'));
      })
  );
}

/** Load the saved record (plain state or encrypted record), or null. */
export async function loadRecord() {
  try {
    const v = await run('readonly', (s) => s.get(KEY));
    if (v !== undefined) return v;
  } catch {
    /* fall through */
  }
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Save the record. Throws a friendly error if storage is full or blocked. */
export async function saveRecord(record) {
  try {
    await run('readwrite', (s) => s.put(record, KEY));
    try {
      localStorage.removeItem(LS_KEY); // never leave an older plain copy behind
    } catch {
      /* ignore */
    }
    return;
  } catch {
    /* fall back */
  }
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(record));
  } catch {
    throw new Error('Could not save. Browser storage may be full or disabled.');
  }
}

/** Delete everything Coinkeep stores in this browser. */
export async function clearAll() {
  try {
    await run('readwrite', (s) => s.clear());
  } catch {
    /* ignore */
  }
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('coinkeep')) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

/** Ask the browser not to evict our data under storage pressure (best effort). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return Boolean(await navigator.storage?.persist?.());
  } catch {
    return false;
  }
}
