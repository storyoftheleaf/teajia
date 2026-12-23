import { hydrateCompassEntries, syncCompassEntries } from '../lib/teaCompassSync';
import { useTeaCompassStore } from '../lib/teaCompassStore';
import {
  api,
  ApiError,
  type ApiRequestInit,
  isTokenScopedToAccount,
  type SampleApiRow,
  type SampleApiWrite,
  type SampleTastingApiRow,
  type SampleSetApiRow,
  type SampleSetApiWrite,
} from '../lib/api';
import type { TeaForm, TeaType, VendorDetails } from '../components/TeaCompass/types';
import { selectSampleSyncPending, useSampleStore } from './sampleStore';
import { SAMPLE_STATUSES, type SampleSet, type SampleSetPurpose, type SampleStatus, type SampleTasting, type TeaSample } from './types';
import type { TastingData } from '../types';

export type SyncedTeaSample = TeaSample & { accountId: string };
export type SyncedSampleSet = SampleSet & { accountId: string; synced: true };
type BackgroundOptions = Pick<ApiRequestInit, 'background' | 'expectedAuth'>;

const BACKGROUND_REQUEST = { background: true } as const;

export interface SampleRemoteApi {
  sampleSets: {
    list: (options?: BackgroundOptions) => Promise<{ sets: SampleSetApiRow[] }>;
    create: (set: SampleSetApiWrite, options?: BackgroundOptions) => Promise<SampleSetApiRow>;
    update: (id: string, updates: Partial<SampleSetApiWrite>, options?: BackgroundOptions) => Promise<SampleSetApiRow>;
    remove: (id: string, options?: BackgroundOptions) => Promise<{ success: true }>;
  };
  samples: {
    list: (params?: { setId?: string; status?: string }, options?: BackgroundOptions) => Promise<{ samples: SampleApiRow[] }>;
    create: (sample: SampleApiWrite, options?: BackgroundOptions) => Promise<SampleApiRow>;
    update: (id: string, updates: Partial<SampleApiWrite>, options?: BackgroundOptions) => Promise<SampleApiRow>;
    remove: (id: string, options?: BackgroundOptions) => Promise<{ success: true }>;
    addTasting?: (
      id: string,
      tasting: import('../lib/api').SampleTastingApiWrite,
      options?: BackgroundOptions,
    ) => Promise<SampleTastingApiRow>;
  };
}

function arrayValue(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value !== 'string' || !value) return [];
  try { return arrayValue(JSON.parse(value)); } catch { return []; }
}

export function sampleFromApi(row: SampleApiRow): SyncedTeaSample {
  return {
    id: row.id,
    accountId: row.account_id,
    name: row.name,
    chineseName: row.chinese_name,
    type: row.type as TeaType | undefined,
    form: row.form as TeaForm | undefined,
    year: row.year,
    originRegion: row.origin_region,
    sourceId: row.source_id,
    sourceName: row.source_name,
    sourceContact: row.source_contact as VendorDetails | undefined,
    productId: row.product_id,
    compassEntryId: row.compass_entry_id,
    teaKey: row.tea_key,
    setId: row.set_id,
    tastings: (row.tastings ?? []).map(tastingFromApi),
    status: SAMPLE_STATUSES.includes(row.status as SampleStatus) ? row.status as SampleStatus : 'untasted',
    grams: row.grams ?? null,
    notes: row.notes,
    photos: arrayValue(row.photos),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by === 'customer' ? 'customer' : 'admin',
    synced: true,
  };
}

function tastingFromApi(row: SampleTastingApiRow): SampleTasting {
  return {
    id: row.id,
    tasterId: row.taster_id,
    tasterName: row.taster_name,
    tasting: row.tasting as TastingData,
    rating: row.rating,
    verdict: row.verdict as SampleTasting['verdict'],
    wouldBuy: Boolean(row.would_buy),
    personalNote: row.personal_note,
    createdAt: row.created_at,
  };
}

export function sampleSetFromApi(row: SampleSetApiRow, samples: TeaSample[]): SyncedSampleSet {
  return {
    id: row.id,
    accountId: row.account_id,
    name: row.name,
    sourceId: row.source_id,
    sourceName: row.source_name,
    sampleIds: samples.filter((sample) => sample.setId === row.id).map((sample) => sample.id),
    purpose: row.purpose as SampleSetPurpose,
    sharedWith: arrayValue(row.shared_with),
    panelAccountIds: arrayValue(row.panel_account_ids),
    notes: row.notes,
    archived: Boolean(row.archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    synced: true,
  };
}

function sampleSetToApi(sampleSet: SampleSet): SampleSetApiWrite {
  return {
    id: sampleSet.id,
    name: sampleSet.name,
    source_id: sampleSet.sourceId,
    source_name: sampleSet.sourceName,
    purpose: sampleSet.purpose,
    notes: sampleSet.notes,
    shared_with: sampleSet.sharedWith,
    panel_account_ids: sampleSet.panelAccountIds,
    archived: sampleSet.archived,
  };
}

function sampleToApi(sample: TeaSample): SampleApiWrite {
  return {
    id: sample.id,
    name: sample.name,
    chinese_name: sample.chineseName,
    type: sample.type,
    form: sample.form,
    year: sample.year,
    origin_region: sample.originRegion,
    source_id: sample.sourceId,
    source_name: sample.sourceName,
    source_contact: sample.sourceContact as Record<string, unknown> | undefined,
    product_id: sample.productId,
    compass_entry_id: sample.compassEntryId,
    set_id: sample.setId,
    status: sample.status,
    ...(sample.grams == null ? {} : { grams: sample.grams }),
    notes: sample.notes,
    photos: sample.photos,
    tea_key: sample.teaKey,
    created_by: sample.createdBy,
  };
}

function sampleSetUpdatesToApi(updates: Partial<SampleSet>): Partial<SampleSetApiWrite> {
  const keys: Array<keyof SampleSet> = ['name', 'sourceId', 'sourceName', 'purpose', 'notes', 'sharedWith', 'panelAccountIds', 'archived'];
  const apiKeys: Array<keyof SampleSetApiWrite> = ['name', 'source_id', 'source_name', 'purpose', 'notes', 'shared_with', 'panel_account_ids', 'archived'];
  const output: Partial<SampleSetApiWrite> = {};
  keys.forEach((key, index) => { if (key in updates) output[apiKeys[index]] = updates[key] as never; });
  return output;
}

function sampleUpdatesToApi(updates: Partial<TeaSample>): Partial<SampleApiWrite> {
  const keyMap: Partial<Record<keyof TeaSample, keyof SampleApiWrite>> = {
    name: 'name', chineseName: 'chinese_name', type: 'type', form: 'form', year: 'year',
    originRegion: 'origin_region', sourceId: 'source_id', sourceName: 'source_name', sourceContact: 'source_contact',
    productId: 'product_id', compassEntryId: 'compass_entry_id', setId: 'set_id', status: 'status', grams: 'grams',
    notes: 'notes', photos: 'photos', teaKey: 'tea_key',
  };
  const output: Partial<SampleApiWrite> = {};
  for (const [clientKey, apiKey] of Object.entries(keyMap) as Array<[keyof TeaSample, keyof SampleApiWrite]>) {
    // The API marks a weight as measured whenever the grams key is present.
    if (clientKey === 'grams' && updates.grams == null) continue;
    if (clientKey in updates) output[apiKey] = updates[clientKey] as never;
  }
  return output;
}

export function createSampleRepository(options: {
  remote?: SampleRemoteApi;
  isReady?: (accountId: string, userId?: string | null) => boolean;
  store?: typeof useSampleStore;
} = {}) {
  const remote: SampleRemoteApi = options.remote ?? { sampleSets: api.sampleSets, samples: api.samples };
  const isReady = options.isReady ?? isTokenScopedToAccount;
  const store = options.store ?? useSampleStore;
  let operationGeneration = 0;
  const canApply = (generation: number, accountId: string, userId?: string | null) => (
    generation === operationGeneration
    && isReady(accountId, userId)
    && store.getState().accountScopeId === accountId
  );

  // Both entry points read fresh data. Only boot shares that one operation's
  // authoritative lists between hydration and sync; no later call can reuse it.
  async function syncAccount(accountId: string, hydrateFirst: boolean): Promise<{ status: 'not-ready' | 'synced' | 'stale' }> {
    const requestGeneration = ++operationGeneration;
    // Even a second person signing in to the same shop owns a different
    // Library queue. Never resume this save using their pending work.
    const { accountScopeRevision: revision, userScopeId } = useTeaCompassStore.getState();
    const stillCurrent = () => canApply(requestGeneration, accountId, userScopeId)
      && useTeaCompassStore.getState().accountScopeRevision === revision;
    if (!isReady(accountId, userScopeId)) return { status: 'not-ready' };
    const [initialSets, initialSamples] = await Promise.all([
      remote.sampleSets.list(BACKGROUND_REQUEST),
      remote.samples.list(undefined, BACKGROUND_REQUEST),
    ]);
    if (!stillCurrent()) return { status: 'stale' };

    if (hydrateFirst) {
      const samples = initialSamples.samples.map(sampleFromApi);
      const sampleSets = initialSets.sets.map((set) => sampleSetFromApi(set, samples));
      // Reconcile before the write snapshot, just as the former hydrate→sync
      // chain did, while retaining this operation's generation and read pair.
      if (!store.getState().reconcileRemote(accountId, samples, sampleSets)
        || !stillCurrent()) return { status: 'stale' };
    }

    const snapshot = store.getState();
    const remoteSetsById = new Map(initialSets.sets.map((set) => [set.id, set]));
    const remoteSamplesById = new Map(initialSamples.samples.map((sample) => [sample.id, sample]));
    if (hydrateFirst) {
      const hasMissingTastings = snapshot.samples.some((sample) => {
        const remoteTastingIds = new Set((remoteSamplesById.get(sample.id)?.tastings ?? []).map((tasting) => tasting.id));
        return sample.tastings.some((tasting) => !remoteTastingIds.has(tasting.id));
      });
      // Reuse is read-only. Pending work retains the former hydrate→fresh-sync
      // boundary; no write may be authorized from the hydration snapshot.
      if (selectSampleSyncPending(snapshot) || hasMissingTastings) return syncAccount(accountId, false);
    }
    let wroteRemote = false;

    for (const id of snapshot.sampleTombstones) {
      if (!stillCurrent()) return { status: 'stale' };
      if (remoteSamplesById.has(id)) {
        await remote.samples.remove(id, BACKGROUND_REQUEST);
        wroteRemote = true;
      }
      remoteSamplesById.delete(id);
    }
    for (const id of snapshot.sampleSetTombstones) {
      if (!stillCurrent()) return { status: 'stale' };
      if (remoteSetsById.has(id)) {
        await remote.sampleSets.remove(id, BACKGROUND_REQUEST);
        wroteRemote = true;
      }
      remoteSetsById.delete(id);
      for (const [sampleId, sample] of remoteSamplesById) {
        if (sample.set_id === id) remoteSamplesById.delete(sampleId);
      }
    }

    // Quick Add creates three linked records. A Library tea naming a batch
    // needs the batch first, and the portion needs the tea. A list of existing
    // teas still adopts the server's supplier batches without creating a set.
    const library = useTeaCompassStore.getState();
    const linked = new Set(snapshot.samples.filter(s => !s.synced && s.compassEntryId).map(s => s.compassEntryId));
    const pendingTeas = library.accountScopeId === accountId
      ? library.entries.filter(entry => !entry.synced && linked.has(entry.id))
      : [];
    const neededSets = new Set(pendingTeas.map(entry => entry.sampleSetId));
    const batchRequest = userScopeId
      ? { background: true, expectedAuth: { accountId, userId: userScopeId } }
      : BACKGROUND_REQUEST;
    const deferred = new Set<string>();
    const rememberCreate = (id: string, pendingCreate: SampleSet['pendingCreate']) => {
      // Bookkeeping only. Do not schedule another sync or touch the edit time.
      store.setState(state => ({
        sampleSets: state.sampleSets.map(batch => batch.id === id ? { ...batch, pendingCreate } : batch),
      }));
    };
    for (const sampleSet of snapshot.sampleSets.filter((item) => item.synced !== true)) {
      if (!stillCurrent()) return { status: 'stale' };
      const pending = sampleSet.pendingCreate;
      if (pending && (pending.userId !== library.userScopeId || pending.conflict)) {
        deferred.add(sampleSet.id);
        continue;
      }
      const members = snapshot.samples.filter((sample) => sample.setId === sampleSet.id);
      if (!pending && !neededSets.has(sampleSet.id) && !remoteSetsById.has(sampleSet.id)
        && members.length > 0 && members.every(sample => sample.compassEntryId)) continue;
      const saved = remoteSetsById.get(sampleSet.id);
      // Seeing the id in a list is not an acknowledgement. After a lost
      // reply, only the original POST checks the author and all saved values.
      const updating = saved && sampleSet.accountId === accountId && !pending;
      const write = updating ? sampleSetUpdatesToApi(sampleSet) : sampleSetToApi(sampleSet);
      // Older databases return an empty panel list even without the optional
      // column. An ordinary edit must not try to write it. Explicitly clearing
      // an existing invitation list still sends the empty array.
      if (!saved?.panel_account_ids?.length && !write.panel_account_ids?.length) delete write.panel_account_ids;
      let row: SampleSetApiRow;
      if (updating) {
        row = await remote.sampleSets.update(sampleSet.id, write, batchRequest);
      } else {
        // A follow-up PUT can lose its reply too. The list only selects which
        // exact request to check. The guarded POST must still confirm it.
        const update = pending?.attemptedUpdate;
        const appearsApplied = saved && update && Object.entries(update).every(([key, value]) =>
          JSON.stringify(saved[key as keyof SampleSetApiWrite]) === JSON.stringify(value));
        const original = {
          request: pending && appearsApplied ? { ...pending.request, ...update } : pending?.request ?? write,
          userId: library.userScopeId,
        };
        if (!pending) rememberCreate(sampleSet.id, original);
        try {
          row = await remote.sampleSets.create(original.request, batchRequest);
        } catch (error) {
          if (!stillCurrent()) return { status: 'stale' };
          if (!(error instanceof ApiError) || error.status !== 409) throw error;
          const shopName = error.data?.shop_name;
          rememberCreate(sampleSet.id, { ...original, conflict: typeof shopName === 'string' ? { shopName } : {} });
          deferred.add(sampleSet.id);
          continue;
        }
        if (!stillCurrent()) return { status: 'stale' };
        if (row.id !== sampleSet.id || row.account_id !== accountId) throw new Error('The batch could not be confirmed.');
        // Follow the acknowledgement with just the edits made since the
        // original POST, e.g. the first tea supplying a vendor to an empty set.
        if (pending) {
          const edits = sampleSetUpdatesToApi(sampleSet);
          for (const key of Object.keys(edits) as Array<keyof SampleSetApiWrite>) {
            if (JSON.stringify(write[key]) === JSON.stringify(original.request[key])) delete edits[key];
          }
          if (Object.keys(edits).length) {
            rememberCreate(sampleSet.id, { ...original, attemptedUpdate: edits });
            row = await remote.sampleSets.update(sampleSet.id, edits, batchRequest);
          }
        }
      }
      wroteRemote = true;
      remoteSetsById.set(row.id, row);
      if (!stillCurrent()) return { status: 'stale' };
      if (neededSets.has(sampleSet.id)) {
        if (row.id !== sampleSet.id || row.account_id !== accountId) throw new Error('The batch could not be confirmed.');
        if (store.getState().getSampleSet(sampleSet.id)?.updatedAt !== sampleSet.updatedAt) return { status: 'stale' };
        store.getState().markRemoteCommitted(accountId, [], [sampleSet.id]);
      }
    }
    const readyTeas = pendingTeas.filter(entry => !entry.sampleSetId || !deferred.has(entry.sampleSetId));
    if (readyTeas.length) {
      await syncCompassEntries(accountId);
      const current = useTeaCompassStore.getState();
      if (!stillCurrent()) return { status: 'stale' };
      const saved = new Set(current.entries.filter(entry => entry.synced).map(entry => entry.id));
      if (readyTeas.some(entry => !saved.has(entry.id))) throw new Error('The tea is still waiting to save to the Library.');
    }
    const canonicalIds = new Map<string, string>();
    const readySamples = snapshot.samples.filter(sample => !deferred.has(sample.setId));
    for (const sample of readySamples.filter((item) => !item.synced)) {
      if (!stillCurrent()) return { status: 'stale' };
      if (!sample.compassEntryId && !remoteSetsById.has(sample.setId)) {
        throw new Error(`Cannot sync sample ${sample.id}: set ${sample.setId} is not persisted`);
      }
      const persisted = sample.accountId === accountId || remoteSamplesById.has(sample.id);
      const previous = remoteSamplesById.get(sample.id);
      const row = persisted && remoteSamplesById.has(sample.id)
        ? await remote.samples.update(sample.id, sampleUpdatesToApi(sample), BACKGROUND_REQUEST)
        : await remote.samples.create(sampleToApi(sample), BACKGROUND_REQUEST);
      wroteRemote = true;
      if (!stillCurrent()) return { status: 'stale' };
      canonicalIds.set(sample.id, row.id);
      if (row.id !== sample.id) remoteSamplesById.delete(sample.id);
      store.getState().adoptRemoteSample(accountId, sample.id, sampleFromApi(row), sample.updatedAt);
      remoteSamplesById.set(row.id, {
        ...row,
        tastings: row.tastings ?? previous?.tastings ?? [],
      });
    }
    for (const sample of readySamples) {
      const canonicalId = canonicalIds.get(sample.id) ?? sample.id;
      const remoteSample = remoteSamplesById.get(canonicalId);
      if (!remoteSample) continue;
      const remoteTastingIds = new Set((remoteSample.tastings ?? []).map((tasting) => tasting.id));
      for (const tasting of sample.tastings.filter((item) => !remoteTastingIds.has(item.id))) {
        if (!stillCurrent()) return { status: 'stale' };
        if (!remote.samples.addTasting) throw new Error('Sample tasting persistence is unavailable');
        const created = await remote.samples.addTasting(canonicalId, {
          id: tasting.id,
          tasting: tasting.tasting,
          rating: tasting.rating,
          verdict: tasting.verdict,
          wouldBuy: tasting.wouldBuy,
          personalNote: tasting.personalNote,
          tasterName: tasting.tasterName,
        }, BACKGROUND_REQUEST);
        wroteRemote = true;
        remoteTastingIds.add(created.id);
        remoteSample.tastings = [...(remoteSample.tastings ?? []), created];
      }
    }

    // The initial lists already are the authoritative result of a read-only
    // sync. Reread only after writes that may change identities or relations.
    const [finalSets, finalSamples] = wroteRemote ? await Promise.all([
      remote.sampleSets.list(BACKGROUND_REQUEST),
      remote.samples.list(undefined, BACKGROUND_REQUEST),
    ]) : [initialSets, initialSamples];
    if (!stillCurrent()) return { status: 'stale' };
    const samples = finalSamples.samples.map(sampleFromApi);
    const sampleSets = finalSets.sets.map((set) => sampleSetFromApi(set, samples));
    const current = store.getState();
    const committedSampleIds = readySamples.filter((sample) => (
      !sample.synced
      && current.samples.find((candidate) => candidate.id === (canonicalIds.get(sample.id) ?? sample.id))?.updatedAt === (remoteSamplesById.get(canonicalIds.get(sample.id) ?? sample.id)?.updated_at ?? sample.updatedAt)
    )).map((sample) => canonicalIds.get(sample.id) ?? sample.id);
    const committedSetIds = snapshot.sampleSets.filter((sampleSet) => (
      sampleSet.synced !== true && !deferred.has(sampleSet.id)
      && current.sampleSets.find((candidate) => candidate.id === sampleSet.id)?.updatedAt === sampleSet.updatedAt
    )).map((sampleSet) => sampleSet.id);
    if (!store.getState().markRemoteCommitted(
      accountId,
      committedSampleIds,
      committedSetIds,
    )) return { status: 'stale' };
    if (!store.getState().clearRemoteTombstones(
      accountId,
      snapshot.sampleTombstones,
      snapshot.sampleSetTombstones,
    )) return { status: 'stale' };
    const active = store.getState().reconcileRemote(accountId, samples, sampleSets);
    // useCompassSync already hydrates Compass alongside boot. Only writes
    // or a later standalone sync require another authoritative read.
    if (active && options.remote === undefined && (!hydrateFirst || wroteRemote)) {
      await hydrateCompassEntries(accountId).catch(() => {});
    }
    return { status: active && (deferred.size === 0 || wroteRemote) ? 'synced' : 'stale' };
  }

  return {
    async hydrate(accountId: string): Promise<{ status: 'not-ready' | 'hydrated' | 'stale' }> {
      const requestGeneration = ++operationGeneration;
      if (!isReady(accountId)) return { status: 'not-ready' };
      const [setsResponse, samplesResponse] = await Promise.all([
        remote.sampleSets.list(BACKGROUND_REQUEST),
        remote.samples.list(undefined, BACKGROUND_REQUEST),
      ]);
      if (
        !canApply(requestGeneration, accountId)
      ) return { status: 'stale' };
      const samples = samplesResponse.samples.map(sampleFromApi);
      const sampleSets = setsResponse.sets.map((set) => sampleSetFromApi(set, samples));
      const active = store.getState().reconcileRemote(accountId, samples, sampleSets);
      return { status: active ? 'hydrated' : 'stale' };
    },
    async sync(accountId: string): Promise<{ status: 'not-ready' | 'synced' | 'stale' }> {
      return syncAccount(accountId, false);
    },
    async boot(accountId: string): Promise<{ status: 'not-ready' | 'synced' | 'stale' }> {
      return syncAccount(accountId, true);
    },
    async createSet(sampleSet: SampleSet): Promise<SyncedSampleSet> {
      return sampleSetFromApi(await remote.sampleSets.create(sampleSetToApi(sampleSet)), []);
    },
    async updateSet(id: string, updates: Partial<SampleSet>): Promise<SyncedSampleSet> {
      return sampleSetFromApi(await remote.sampleSets.update(id, sampleSetUpdatesToApi(updates)), []);
    },
    async removeSet(id: string): Promise<void> { await remote.sampleSets.remove(id); },
    async createSample(sample: TeaSample): Promise<SyncedTeaSample> {
      return sampleFromApi(await remote.samples.create(sampleToApi(sample)));
    },
    async updateSample(id: string, updates: Partial<TeaSample>): Promise<SyncedTeaSample> {
      return sampleFromApi(await remote.samples.update(id, sampleUpdatesToApi(updates)));
    },
    async removeSample(id: string): Promise<void> { await remote.samples.remove(id); },
  };
}

export const sampleRepository = createSampleRepository();
