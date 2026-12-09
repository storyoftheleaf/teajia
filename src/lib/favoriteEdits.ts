export type FavoriteScope = { userId: string; accountId: string | null };
type FavoriteEdit = { id: string; saved: boolean; requestedAt: number };

export const FAVORITE_REMOVED_EVENT = 'teajia:favorite-removed';

const removalPrefix = 'teajia-favorite-removed:';
const editsByScope = new Map<string, Map<string, FavoriteEdit>>();
const removals = new Map<string, number>();

function keyFor({ userId, accountId }: FavoriteScope): string {
  return 'teajia-favorite-edits:' + JSON.stringify([userId, accountId]);
}

function removalKey(userId: string, id: string): string {
  return removalPrefix + JSON.stringify([userId, id]);
}

export function favoriteRemovedFromKey(key: string | null, userId: string): string | null {
  if (!key?.startsWith(removalPrefix + '[' + JSON.stringify(userId) + ',')) return null;
  try {
    const [, id] = JSON.parse(key.slice(removalPrefix.length));
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

function editsFor(key: string): Map<string, FavoriteEdit> {
  const existing = editsByScope.get(key);
  if (existing) return existing;

  const edits = new Map<string, FavoriteEdit>();
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    if (Array.isArray(stored)) {
      for (const entry of stored) {
        if (typeof entry?.id === 'string' && typeof entry.saved === 'boolean') {
          edits.set(entry.id, { id: entry.id, saved: entry.saved, requestedAt: Number(entry.requestedAt) || 0 });
        }
      }
    }
  } catch { /* keep an in-memory queue if storage is unavailable */ }
  editsByScope.set(key, edits);
  return edits;
}

function persistEdits(key: string, edits: Map<string, FavoriteEdit>) {
  try {
    if (edits.size > 0) sessionStorage.setItem(key, JSON.stringify([...edits.values()]));
    else sessionStorage.removeItem(key);
  } catch { /* edits can still be retried in this page */ }
}

export function favoriteEditTime(): number {
  return performance.timeOrigin + performance.now();
}

export function setPendingFavorite(scope: FavoriteScope, id: string, saved: boolean) {
  const key = keyFor(scope);
  const edits = editsFor(key);
  edits.set(id, { id, saved, requestedAt: favoriteEditTime() });
  persistEdits(key, edits);
}

export function pendingFavorites(scope: FavoriteScope): FavoriteEdit[] {
  const key = keyFor(scope);
  const edits = editsFor(key);
  let changed = false;
  for (const [id, edit] of edits) {
    if (!edit.saved) continue;
    const removedAt = recordedRemoval(removalKey(scope.userId, id));
    if (removedAt !== null && edit.requestedAt <= removedAt) {
      // Keep a delete queued in case the old save already left this tab.
      edits.set(id, { id, saved: false, requestedAt: removedAt });
      changed = true;
    }
  }
  if (changed) persistEdits(key, edits);
  return [...edits.values()];
}

export function acknowledgeFavorite(scope: FavoriteScope, edit: FavoriteEdit) {
  // Read shared removals before accepting the reply to a save already in flight.
  pendingFavorites(scope);
  const key = keyFor(scope);
  const edits = editsFor(key);
  if (edits.get(edit.id) !== edit) return;
  edits.delete(edit.id);
  persistEdits(key, edits);
}

function recordedRemoval(key: string): number | null {
  let stored: string | null = null;
  try { stored = localStorage.getItem(key); } catch { /* use this tab's copy */ }
  const memory = removals.get(key) ?? 0;
  return Math.max(Number(stored) || 0, memory) || null;
}

export function recordFavoriteRemoval(userId: string, id: string, requestedAt: number) {
  const key = removalKey(userId, id);
  const latest = Math.max(recordedRemoval(key) ?? 0, requestedAt);
  removals.set(key, latest);
  // Another tab may be reloading or offline when the person removes the tea.
  try { localStorage.setItem(key, String(latest)); } catch { /* other tabs have their own storage */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(FAVORITE_REMOVED_EVENT, { detail: key }));
}

export function applyFavoriteEdits(saved: string[], edits: FavoriteEdit[]): string[] {
  const favorites = new Set(saved);
  for (const edit of edits) {
    if (edit.saved) favorites.add(edit.id);
    else favorites.delete(edit.id);
  }
  return [...favorites];
}
