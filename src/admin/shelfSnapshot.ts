import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { AUTH_TOKEN_CHANGED_EVENT, getTokenClaims } from '../lib/api';
import type { Product } from './types';

/*
 * Stock opens at once from the last list this browser saw, then reads the
 * server behind it (Adrian, 2026-12-18: "pages open without waiting on the
 * server"). The snapshot is one account's shelf for one signed-in person, kept
 * in IndexedDB on that device only; signing out wipes every snapshot. It never
 * stands in for a read: the full list is always requested when Stock opens,
 * and the server's answer replaces the snapshot the moment it arrives.
 */

const DB_NAME = 'teajia-admin-shelf';
const STORE = 'shelves';
const WRITE_DELAY_MS = 800;

export interface ShelfSnapshot { savedAt: number; rows: Product[] }

let opening: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  opening ??= new Promise(resolve => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return opening;
}

function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return open().then(db => db ? new Promise<T | null>(resolve => {
    try {
      const request = act(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  }) : null);
}

export const shelfSnapshotKey = (accountScope: string, userScope: string) => `${accountScope}\u0000${userScope}`;

export function readShelfSnapshot(key: string): Promise<ShelfSnapshot | null> {
  return run<ShelfSnapshot>('readonly', store => store.get(key)).then(found =>
    found && Array.isArray(found.rows) && Number.isFinite(found.savedAt) ? found : null);
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** savedAt is when the server last answered for these rows, never the write time. */
export function writeShelfSnapshot(key: string, rows: Product[], savedAt: number): void {
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => {
    timers.delete(key);
    if (!getTokenClaims()) return;
    void run('readwrite', store => store.put({ savedAt, rows } satisfies ShelfSnapshot, key));
  }, WRITE_DELAY_MS));
}

export function clearShelfSnapshots(): Promise<void> {
  timers.forEach(timer => clearTimeout(timer));
  timers.clear();
  return run('readwrite', store => store.clear()).then(() => undefined);
}

/** Paints the snapshot only while the shelf has nothing yet; the read already
 * in flight replaces it. updatedAt is when it was saved, so it is never fresh. */
export async function paintShelfSnapshot(client: QueryClient, queryKey: QueryKey, key: string, scopeIsCurrent: () => boolean): Promise<boolean> {
  if (client.getQueryData(queryKey) !== undefined) return false;
  const snapshot = await readShelfSnapshot(key);
  if (!snapshot || !scopeIsCurrent() || client.getQueryData(queryKey) !== undefined) return false;
  client.setQueryData<Product[]>(queryKey, snapshot.rows, { updatedAt: snapshot.savedAt });
  return true;
}

// Signing out (or a token that no longer reads) leaves nothing behind.
if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, () => { if (!getTokenClaims()) void clearShelfSnapshots(); });
}
