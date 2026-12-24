// WebKit can accept Cache.put, keep the cache name and lose every response
// on a reload. Keep new photographs as bytes in IndexedDB. Earlier visits
// and phones without IndexedDB still use the original per-invitation cache.
// Both stores are local to this site and share the same expiry and removal.
const DATABASE = 'teajia-way-photos';
const STORE = 'photos';
const CACHE_PREFIX = 'teajia-way:';
const cacheName = (page: string) => `${CACHE_PREFIX}${page}`;

interface Photo {
  bytes: ArrayBuffer;
  type: string;
}

// Compound keys are [invitation, unsigned photo URL]. An array sorts after
// any string in IndexedDB, so this range covers just this invitation.
const pageKeys = (page: string) => IDBKeyRange.bound([page], [page, []]);

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise<IDBDatabase | null>(resolve => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  }).catch(() => null);
}

function transact<T>(db: IDBDatabase, mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = use(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

// If the browser denied one store while an invitation was withdrawn, a
// later visit must still find its photographs without the deleted directions.
// Read keys only. A first visit should not create a database for this check.
export async function keptPhotoPages(): Promise<Set<string>> {
  const pages = new Set<string>();
  try {
    for (const name of await caches.keys()) {
      if (name.startsWith(CACHE_PREFIX)) pages.add(name.slice(CACHE_PREFIX.length));
    }
  } catch { /* Cache Storage unavailable */ }
  try {
    if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === DATABASE)) return pages;
    const db = await openDatabase();
    if (!db) return pages;
    try {
      const keys = await transact(db, 'readonly', store => store.getAllKeys());
      for (const key of keys) if (Array.isArray(key) && typeof key[0] === 'string') pages.add(key[0]);
    } finally { db.close(); }
  } catch { /* try again on the next visit */ }
  return pages;
}

export async function forgetWayPhotos(page: string) {
  const cleared = (async () => {
    const db = await openDatabase();
    if (!db) return;
    try { await transact(db, 'readwrite', store => store.delete(pageKeys(page))); }
    finally { db.close(); }
  })();
  await Promise.allSettled([cleared, (async () => caches.delete(cacheName(page)))()]);
}

export async function openWayPhotos(page: string) {
  const db = await openDatabase();
  let cache: Cache | undefined;
  try {
    const name = cacheName(page);
    if (!db || await caches.has(name)) cache = await caches.open(name);
  } catch { /* a browser can deny Cache Storage independently */ }
  if (!db && !cache) return null;
  return {
    close: () => db?.close(),
    async keys() {
      const keys = db ? await transact(db, 'readonly', store => store.getAllKeys(pageKeys(page))) : [];
      const urls = keys.map(key => (key as [string, string])[1]);
      return new Set([...urls, ...(await cache?.keys() ?? []).map(request => request.url)]);
    },
    async read(key: string): Promise<Blob | undefined> {
      const photo: Photo | undefined = db ? await transact(db, 'readonly', store => store.get([page, key])) : undefined;
      if (photo) return new Blob([photo.bytes], { type: photo.type });
      return (await cache?.match(key))?.blob();
    },
    async put(key: string, response: Response, stillWanted: () => boolean) {
      if (!db) {
        if (stillWanted()) await cache?.put(key, response);
        return;
      }
      const photo: Photo = { bytes: await response.arrayBuffer(), type: response.headers.get('Content-Type') ?? '' };
      if (stillWanted()) await transact(db, 'readwrite', store => store.put(photo, [page, key]));
    },
    async remove(key: string) {
      if (db) await transact(db, 'readwrite', store => store.delete([page, key]));
      await cache?.delete(key);
    },
  };
}
