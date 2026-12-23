import { useNotesStore, notesPersonKey } from './notesStore';
import { noteToPayload, sessionToPayload } from './notesSync';
import { canonicalCurrency } from './currency';
import { useTeaCompassStore } from './teaCompassStore';
import { useSampleStore } from '../samples/sampleStore';
import { api, hasToken, isTokenScopedToAccount, isTransientApiError } from './api';
import { normalizeCompassEntry, type TeaCompassEntry } from '../components/TeaCompass/types';
import { CAMEL_TO_SNAKE, COMPASS_SYNC_COLUMNS, SNAKE_TO_CAMEL, changeHint, editsAfterAcknowledgement, syncValue } from './compassFieldEdits';

const scopedRequest = (accountId: string, userId: string) => ({
  background: true as const, expectedAuth: { accountId, userId },
});

// ── Case conversion helpers ──
// The column map lives in compassFieldEdits.ts, which the store also reads.

function toSnakeCase(entry: TeaCompassEntry): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(entry)) {
    if (key === 'givenName' && Object.prototype.hasOwnProperty.call(entry, 'syncedGivenName') && (value ?? null) === entry.syncedGivenName) continue;
    const snakeKey = CAMEL_TO_SNAKE[key] || key;
    if (!COMPASS_SYNC_COLUMNS.has(snakeKey)) continue;

    // `decision` intentionally passes through unchanged: unlike status and
    // verdict it is an independent sourcing choice with matching API/DB naming.
    result[snakeKey] = syncValue(snakeKey, value);
  }
  return result;
}

export function toCamelCase(row: Record<string, any>): TeaCompassEntry {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(row)) {
    // Skip DB-only fields
    if (key === 'user_id') continue;

    const camelKey = SNAKE_TO_CAMEL[key] || key;

    // Parse JSON strings back to objects/arrays
    if (key === 'photos' || key === 'photo_roles' || key === 'audio_clips' || key === 'tasting' || key === 'route_quotes' || key === 'tasting_history') {
      const empty = key === 'tasting' || key === 'photo_roles' ? undefined : [];
      try {
        result[camelKey] = typeof value === 'string' ? (value ? JSON.parse(value) : empty) : value ?? empty;
      } catch {
        result[camelKey] = empty;
      }
    } else {
      result[camelKey] = value;
    }
  }
  // Ensure required defaults
  result.synced = true;
  result.syncedGivenName = result.givenName ?? null;
  result.priceCurrency = canonicalCurrency(result.priceCurrency) || 'Yuan';
  result.quantity = result.quantity ?? 1;
  result.notes = result.notes || '';
  result.photos = result.photos || [];
  result.audioClips = result.audioClips || [];
  result.status = result.status || 'noted';
  result.category = result.category || 'tea';
  result.createdAt = result.createdAt || new Date().toISOString();
  result.updatedAt = result.updatedAt || new Date().toISOString();
  // Canonical durable lifecycle drives identity; retain the boolean only as a
  // compatibility mirror for older consumers during migration.
  if (result.sampleState != null) result.isSample = true;

  return normalizeCompassEntry(result as TeaCompassEntry);
}

// ── Pending-work helpers ──

/** True while anything still needs to reach the server, unsynced entries,
 *  unconfirmed deletes, or unretried draft promotions. Drives the retry
 *  heartbeat in useCompassSync. */
export function compassHasPendingWork(accountId?: string | null): boolean {
  const s = useTeaCompassStore.getState();
  if (!accountId || !s.userScopeId || s.accountScopeId !== accountId || !isTokenScopedToAccount(accountId, s.userScopeId)) return false;
  return s.deletedIds.length > 0
    || s.pendingPromotions.length > 0
    || s.entries.some(e => !e.synced);
}

/** Retry explicit Inventory creation requests that failed after the user chose it.
 *  Runs after entry sync so the worker can see the entry. Promotion is
 *  idempotent server-side (returns the existing draft), so retries are safe. */
async function retryPendingPromotions(accountId: string): Promise<void> {
  if (!hasToken()) return;
  const store = useTeaCompassStore.getState();
  if (!store.userScopeId || !isTokenScopedToAccount(accountId, store.userScopeId)) return;
  const accountRevision = store.accountScopeRevision;
  if (store.accountScopeId !== accountId) return;
  for (const id of store.pendingPromotions) {
    const before = useTeaCompassStore.getState();
    if (before.accountScopeId !== accountId || before.accountScopeRevision !== accountRevision) return;
    // Entry deleted since, nothing left to promote.
    if (!store.entries.some(e => e.id === id)) {
      useTeaCompassStore.getState().removePendingPromotion(id);
      continue;
    }
    try {
      const { id: productId } = await api.compass.promote(id, scopedRequest(accountId, store.userScopeId!));
      const current = useTeaCompassStore.getState();
      if (current.accountScopeId !== accountId || current.accountScopeRevision !== accountRevision) return;
      useTeaCompassStore.getState().updateEntry(id, { draftProductId: productId, synced: false });
      useTeaCompassStore.getState().removePendingPromotion(id);
    } catch (error) {
      // A permanent authorization/validation/not-found response cannot heal
      // on a heartbeat. Drop it instead of retrying forever.
      if (
        useTeaCompassStore.getState().accountScopeId === accountId &&
        useTeaCompassStore.getState().accountScopeRevision === accountRevision &&
        !isTransientApiError(error)
      ) useTeaCompassStore.getState().removePendingPromotion(id);
    }
  }
}

/** Retry server deletes for tombstoned ids (deletes whose DELETE call failed,
 *  the "I deleted it and it came back" bug on flaky connections). Each id is
 *  cleared only once its delete confirms; failures keep the tombstone for the
 *  next cycle. Previously this only ran on app-start hydrate, so a delete that
 *  timed out stayed pending until the next full reload. */
export async function retryPendingDeletes(accountId?: string): Promise<void> {
  if (!hasToken()) return;
  const initial = useTeaCompassStore.getState();
  const requestedAccountId = accountId ?? initial.accountScopeId;
  const requestedRevision = initial.accountScopeRevision;
  if (!requestedAccountId || initial.accountScopeId !== requestedAccountId) return;
  if (!initial.userScopeId || !isTokenScopedToAccount(requestedAccountId, initial.userScopeId)) return;
  const { deletedIds } = initial;
  for (const id of deletedIds) {
    const current = useTeaCompassStore.getState();
    if (current.accountScopeId !== requestedAccountId || current.accountScopeRevision !== requestedRevision) return;
    try {
      await api.compass.remove(id, scopedRequest(requestedAccountId, initial.userScopeId!));
      useTeaCompassStore.setState(s => s.accountScopeId === requestedAccountId && s.accountScopeRevision === requestedRevision
        ? { deletedIds: s.deletedIds.filter(d => d !== id), syncError: false }
        : s);
    } catch {
      const current = useTeaCompassStore.getState();
      if (current.accountScopeId === requestedAccountId && current.accountScopeRevision === requestedRevision) {
        useTeaCompassStore.setState({ syncError: true });
      }
    }
  }
}

// ── Sync unsynced entries to D1 ──

const syncQueues = new Map<string, Promise<unknown>>();
function queueCompassWrite<T>(scope: string, work: () => Promise<T>): Promise<T> {
  const previous = syncQueues.get(scope);
  const next = (previous ? previous.catch(() => undefined) : Promise.resolve()).then(work);
  syncQueues.set(scope, next);
  const release = () => { if (syncQueues.get(scope) === next) syncQueues.delete(scope); };
  void next.then(release, release);
  return next;
}

/** Serialize writes for an account so a late request cannot overwrite a newer snapshot. */
export function syncCompassEntries(accountId?: string): Promise<number> {
  const initial = useTeaCompassStore.getState();
  const scope = accountId ?? initial.accountScopeId;
  if (!scope) return Promise.resolve(0);
  const revision = initial.accountScopeRevision;
  return queueCompassWrite(scope, () => {
    const current = useTeaCompassStore.getState();
    return current.accountScopeId === scope && current.accountScopeRevision === revision ? pushCompassEntries(scope) : Promise.resolve(0);
  });
}

async function pushCompassEntries(accountId?: string): Promise<number> {
  if (!hasToken()) return 0;
  const initial = useTeaCompassStore.getState();
  const requestedAccountId = accountId ?? initial.accountScopeId;
  const requestedRevision = initial.accountScopeRevision;
  if (!requestedAccountId || initial.accountScopeId !== requestedAccountId) return 0;
  if (!initial.userScopeId || !isTokenScopedToAccount(requestedAccountId, initial.userScopeId)) return 0;

  // Deletes ride every sync cycle, not just hydrate, a failed delete must
  // not wait for the next app reload to retry.
  await retryPendingDeletes(requestedAccountId);

  const store = useTeaCompassStore.getState();
  if (store.accountScopeId !== requestedAccountId || store.accountScopeRevision !== requestedRevision) return 0;
  // A batch or its supplier can still be local when the Library timer fires.
  // Sending its id early rejects the whole write, including unrelated teas.
  // Samples sends the queued tea once the batch is confirmed.
  const samples = useSampleStore.getState();
  const pendingSets = new Set(samples.accountScopeId === requestedAccountId
    ? samples.sampleSets.filter(set => !set.synced).map(set => set.id)
    : []);
  // Only a queued portion triggers that follow-up. A rename to a saved
  // batch must not hold back independent Library edits on other teas.
  const queuedTeas = new Set(samples.samples
    .filter(sample => !sample.synced && pendingSets.has(sample.setId))
    .map(sample => sample.compassEntryId));
  const unsynced = store.entries.filter(e => !e.synced && !(e.sampleSetId && pendingSets.has(e.sampleSetId) && queuedTeas.has(e.id)));

  if (unsynced.length === 0) {
    // Nothing to push, but an explicit Inventory creation may still be queued.
    await retryPendingPromotions(requestedAccountId);
    return 0;
  }

  // What each entry looked like when it was sent. An edit typed while this
  // request is in the air changes updatedAt, and that entry must stay unsynced
  // so the edit goes out next time: marking it synced here is how a note typed
  // during a save used to be shown as saved and then lost to the server copy.

  try {
    const payload = unsynced.map(toSnakeCase);
    // Which fields each tea changed here, so the server writes only those.
    // Entries with no record of their edits are sent whole, as before.
    const changes = Object.fromEntries(unsynced.flatMap(entry => {
      const hint = changeHint(entry);
      return hint ? [[entry.id, hint]] : [];
    }));
    const request = scopedRequest(requestedAccountId, store.userScopeId!);
    const result = Object.keys(changes).length
      ? await api.compass.sync(payload, request, changes)
      : await api.compass.sync(payload, request);
    const current = useTeaCompassStore.getState();
    if (current.accountScopeId !== requestedAccountId || current.accountScopeRevision !== requestedRevision) return 0;
    const attemptedIds = new Set(unsynced.map(entry => entry.id));
    const attemptedEntries = new Map(unsynced.map(entry => [entry.id, entry]));
    const acknowledgedIds = new Set(
      Array.isArray(result.syncedIds)
        ? result.syncedIds.filter(id => attemptedIds.has(id))
        : [],
    );
    const hasUnacknowledged = acknowledgedIds.size !== unsynced.length;

    // Only explicit per-id acknowledgements are allowed to clear local dirty
    // state. A protected id collision remains unsynced and retries visibly.
    useTeaCompassStore.setState((state) => ({
      entries: state.accountScopeId === requestedAccountId
        ? state.entries.map(e => {
          if (!acknowledgedIds.has(e.id)) return e;
          const sent = attemptedEntries.get(e.id)!;
          if (sent === e) return { ...e, synced: true, syncedGivenName: e.givenName ?? null, unsyncedEdits: undefined };
          // Edited again while the save was in the air: it stays unsent, but
          // only for what the server does not have yet.
          return { ...e, unsyncedEdits: editsAfterAcknowledgement(sent, e) };
        })
        : state.entries,
      syncError: state.accountScopeId === requestedAccountId ? hasUnacknowledged : state.syncError,
    }));

    // Entries are on the server now, safe to retry any queued promotions.
    await retryPendingPromotions(requestedAccountId);

    // The server may have chosen canonical vendor sets, reused a shelf sample,
    // or reconciled lifecycle while accepting these writes. Read those facts
    // back through the guarded merge; a read failure cannot revoke the save.
    const afterPromotions = useTeaCompassStore.getState();
    if (acknowledgedIds.size > 0 && afterPromotions.accountScopeId === requestedAccountId
      && afterPromotions.accountScopeRevision === requestedRevision) {
      await hydrateCompassEntries(requestedAccountId).catch(() => {});
      if (hasUnacknowledged) useTeaCompassStore.setState((state) =>
        state.accountScopeId === requestedAccountId && state.accountScopeRevision === requestedRevision
          ? { syncError: true } : state);
    }

    return acknowledgedIds.size;
  } catch (err) {
    // Offline or error, do NOT mark entries as synced; they will retry next cycle.
    // Flag it so the UI can say "couldn't save" rather than leaving the user to
    // assume a local-only change persisted.
    console.warn('[TeaCompass] Sync failed:', err);
    const current = useTeaCompassStore.getState();
    if (current.accountScopeId === requestedAccountId && current.accountScopeRevision === requestedRevision) {
      useTeaCompassStore.setState({ syncError: true });
    }
    return 0;
  }
}

// ── Hydrate from D1 on app start ──

export async function hydrateCompassEntries(accountId?: string): Promise<void> {
  if (!hasToken()) return;
  const initial = useTeaCompassStore.getState();
  const requestedAccountId = accountId ?? initial.accountScopeId;
  const requestedRevision = initial.accountScopeRevision;
  if (!requestedAccountId || initial.accountScopeId !== requestedAccountId) return;
  if (!initial.userScopeId || !isTokenScopedToAccount(requestedAccountId, initial.userScopeId)) return;

  useTeaCompassStore.getState().setHydrationStatus('loading');

  try {
    const listRequestedAt = Date.now();
    const data = await api.compass.list(undefined, scopedRequest(requestedAccountId, initial.userScopeId!));
    const current = useTeaCompassStore.getState();
    if (current.accountScopeId !== requestedAccountId || current.accountScopeRevision !== requestedRevision) return;
    const rawServerIds = new Set<string>((data.entries || []).map((r: any) => r.id));

    const store = useTeaCompassStore.getState();
    // Tombstoned ids: locally deleted but not yet confirmed gone on the server.
    // Drop them from BOTH the server set and local state so a not-yet-deleted
    // row can't reappear here (the "I deleted it and it came back" bug).
    const deleted = new Set(store.deletedIds);
    const serverEntries: TeaCompassEntry[] = (data.entries || [])
      .map(toCamelCase)
      .filter((e: TeaCompassEntry) => !deleted.has(e.id));
    const localEntries = store.entries.filter(e => !deleted.has(e.id));

    const merged: TeaCompassEntry[] = [];
    const seenIds = new Set<string>();

    // Fields that live ONLY on this device, the compass tables have no
    // columns for them (see migration 082's "localStorage-only" note), so a
    // server row never carries them. Naively replacing a synced local entry
    // with the server row wiped them all on every app start: vendor details
    // vanished, sample verdicts reset, tasting history disappeared from the
    // Library. Carry them over from the local copy whenever the server
    // version wins the merge.
    const CLIENT_ONLY_FIELDS = [
      'vendorDetails', 'tastingHistory', 'isSample',
      'sampleGrams', 'sampleVerdict', 'sampleWouldBuy', 'tasteOrder',
    ] as const;
    const withClientFields = (server: TeaCompassEntry, local: TeaCompassEntry): TeaCompassEntry => {
      const out: any = { ...server };
      for (const field of CLIENT_ONLY_FIELDS) {
        const val = (local as any)[field];
        if (val !== undefined && out[field] === undefined) out[field] = val;
      }
      // teaKey IS a server column, but the bulk-sync handler historically
      // dropped it, so old server rows carry null. Never let a null server
      // value erase a real local key, notes are anchored by it.
      if (out.teaKey == null && local.teaKey != null) out.teaKey = local.teaKey;
      return out as TeaCompassEntry;
    };

    // Local unsynced entries take priority
    for (const local of localEntries) {
      seenIds.add(local.id);
      if (!local.synced) {
        // Local change not yet pushed, keep local version
        merged.push(local);
      } else {
        // Synced locally, prefer server version if it exists (may have newer
        // data), but preserve this device's client-only fields.
        const server = serverEntries.find(s => s.id === local.id);
        // A synced tea the server no longer lists was deleted, archived or
        // merged elsewhere (another device, another Curate, an agent): the
        // list is the account's whole set, unpaged and unfiltered. Keeping the
        // local copy showed a deleted tea on every device that had seen it.
        // The server already refuses writes to such a row, so dropping it here
        // loses nothing; an entry with unsent local changes is kept above.
        // Only a tea untouched here for a minute before this read began is
        // dropped: a tea saved moments ago can be missing from a list that was
        // read just before its save landed, and must not blink out.
        const touchedAt = new Date(local.updatedAt || local.createdAt).getTime();
        const recentlyTouched = !Number.isFinite(touchedAt) || touchedAt > listRequestedAt - 60_000;
        if (server) merged.push(withClientFields(server, local));
        else if (recentlyTouched) merged.push(local);
      }
    }

    // Add server entries that don't exist locally
    for (const server of serverEntries) {
      if (!seenIds.has(server.id)) {
        merged.push(server);
      }
    }

    // Sort by createdAt DESC
    merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // Reaching the server clears any stale "couldn't save" flag.
    useTeaCompassStore.setState((state) => state.accountScopeId === requestedAccountId && state.accountScopeRevision === requestedRevision
      ? { entries: merged, syncError: false, hydrationStatus: 'ready' }
      : state);

    // Reconcile tombstones: a tombstoned id the server no longer has is confirmed
    // gone, forget it. One it still has means an earlier delete didn't land, so
    // retry it, and forget it only once that retry succeeds.
    if (store.deletedIds.length > 0) {
      const confirmedGone = store.deletedIds.filter(id => !rawServerIds.has(id));
      if (confirmedGone.length) {
        useTeaCompassStore.setState(s => s.accountScopeId === requestedAccountId && s.accountScopeRevision === requestedRevision
          ? { deletedIds: s.deletedIds.filter(id => !confirmedGone.includes(id)) }
          : s);
      }
      for (const id of store.deletedIds.filter(id => rawServerIds.has(id))) {
        const current = useTeaCompassStore.getState();
        if (current.accountScopeId !== requestedAccountId || current.accountScopeRevision !== requestedRevision) return;
        api.compass.remove(id, scopedRequest(requestedAccountId, initial.userScopeId!))
          .then(() => useTeaCompassStore.setState(s => ({
            deletedIds: s.accountScopeId === requestedAccountId && s.accountScopeRevision === requestedRevision
              ? s.deletedIds.filter(d => d !== id)
              : s.deletedIds,
          })))
          .catch(() => { /* still unreachable, keep tombstone, retry next hydrate */ });
      }
    }
  } catch (err) {
    const current = useTeaCompassStore.getState();
    if (current.accountScopeId === requestedAccountId && current.accountScopeRevision === requestedRevision) {
      current.setHydrationStatus('error');
    }
    // Offline or error, local data remains available, but the UI must say so.
    console.warn('[TeaCompass] Hydration failed:', err);
  }
}

/** Explicit Save and acquisition wait for this exact tea's server acknowledgement.
 * Background synchronization retains its independent admission and retry policy. */
export async function ensureCompassEncounterSaved(entryId: string): Promise<void> {
  const initial = useTeaCompassStore.getState();
  const scope = initial.accountScopeId, user = initial.userScopeId, revision = initial.accountScopeRevision;
  if (!scope || !user || !hasToken() || !isTokenScopedToAccount(scope, user)) throw new Error('Sign in to save this tea with the shop.');
  initial.retainEntry(entryId);
  await queueCompassWrite(scope, async () => {
    const currentScope = () => {
      const current = useTeaCompassStore.getState();
      if (current.accountScopeId !== scope || current.userScopeId !== user || current.accountScopeRevision !== revision || !isTokenScopedToAccount(scope, user)) {
        throw new Error('The active shop changed. Open this tea in its original shop.');
      }
      return current;
    };
    const sent = currentScope().getEntry(entryId);
    if (!sent) throw new Error('This tea is no longer in the capture.');
    const notesState = useNotesStore.getState(), key = notesPersonKey(scope, user), notesRevision = notesState.scopeRevision;
    const notes = notesState.personScopeKey === key ? notesState.notes.filter(note => !note.synced && note.accountId === scope && note.authorId === user && note.compassEntryId === entryId) : [];
    const batches = Array.from({ length: Math.max(1, Math.ceil(notes.length / 10)) }, (_, i) => notes.slice(i * 10, i * 10 + 10));
    const hint = changeHint(sent);
    try {
      for (const batch of batches) {
        currentScope();
        const sessionIds = new Set(batch.flatMap(note => note.sessionId ? [note.sessionId] : []));
        const sessions = notesState.sessions.filter(session => !session.synced && session.accountId === scope && sessionIds.has(session.id));
        const result = await api.compass.saveEncounter(entryId, {
          entry: sent.synced ? { id: entryId } : toSnakeCase(sent), notes: batch.map(noteToPayload), sessions: sessions.map(sessionToPayload),
          ...(hint ? { changes: { [entryId]: hint } } : {}),
        }, { expectedAuth: { accountId: scope, userId: user } });
        currentScope();
        if (!result.syncedIds.includes(entryId) || batch.some(note => !result.noteIds.includes(note.id)) || sessions.some(session => !result.sessionIds.includes(session.id))) {
          throw new Error('The tea or its notes were not acknowledged. Retry Save.');
        }
        useNotesStore.setState(state => state.personScopeKey === key && state.scopeRevision === notesRevision ? {
          notes: state.notes.map(note => batch.includes(note) ? { ...note, synced: true } : note),
          sessions: state.sessions.map(session => sessions.includes(session) ? { ...session, synced: true } : session),
        } : state);
      }
      useTeaCompassStore.setState(state => ({
        entries: state.entries.map(entry => entry.id !== entryId ? entry : entry === sent
          ? { ...entry, synced: true, syncedGivenName: entry.givenName ?? null, unsyncedEdits: undefined }
          : { ...entry, unsyncedEdits: editsAfterAcknowledgement(sent, entry) }), syncError: false,
      }));
      if (!currentScope().getEntry(entryId)?.synced) throw new Error('Your latest changes are kept here. Save again to finish.');
      const remaining = useNotesStore.getState();
      if (remaining.personScopeKey === key && remaining.notes.some(note => !note.synced && note.accountId === scope && note.authorId === user && note.compassEntryId === entryId)) throw new Error('Your latest changes to the notes are kept here. Save again to finish.');
    } catch (error) {
      const current = useTeaCompassStore.getState();
      if (current.accountScopeId === scope && current.accountScopeRevision === revision) useTeaCompassStore.setState({ syncError: true });
      throw error;
    }
  });
}
