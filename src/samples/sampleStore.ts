import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { hasBeenTasted, type TeaSample, type SampleSet, type SampleTasting, type SampleStatus } from './types';
import { useAppStore } from '../lib/store';

const UNSCOPED_LEGACY_ACCOUNT = '__legacy_unscoped__';

interface SampleAccountData {
  samples: TeaSample[];
  sampleSets: SampleSet[];
  sampleTombstones: string[];
  sampleSetTombstones: string[];
  activeSampleId: string | null;
  activeSetId: string | null;
}

interface SampleStoreState {
  // Data
  samples: TeaSample[];
  sampleSets: SampleSet[];
  sampleTombstones: string[];
  sampleSetTombstones: string[];
  accountScopeId: string | null;
  dataByAccount: Record<string, SampleAccountData>;
  // Bumped ONLY by local edits the user makes. Server reconciliation never
  // touches it, so a finished sync can never re-arm the sync that produced it.
  // The sync hook watches this instead of a derived "is anything pending"
  // boolean: that boolean flickered during reconciliation and drove a hot
  // request loop (~120k requests/day) that ran until the tab was closed.
  outboxRevision: number;
  switchAccount: (accountId: string | null) => void;
  reconcileRemote: (accountId: string, samples: TeaSample[], sampleSets: SampleSet[]) => boolean;
  adoptRemoteSample: (accountId: string, localId: string, remote: TeaSample, expectedUpdatedAt: string) => boolean;
  markRemoteCommitted: (accountId: string, sampleIds: string[], sampleSetIds: string[]) => boolean;
  clearRemoteTombstones: (accountId: string, sampleIds: string[], sampleSetIds: string[]) => boolean;

  // Active selections
  activeSampleId: string | null;
  activeSetId: string | null;

  // Sample actions
  addSample: (sample: TeaSample) => void;
  updateSample: (id: string, updates: Partial<TeaSample>) => void;
  removeSample: (id: string) => void;
  addTasting: (sampleId: string, tasting: SampleTasting) => void;
  updateSampleStatus: (id: string, status: SampleStatus) => void;
  bulkUpdateStatus: (ids: string[], status: SampleStatus) => void;
  archiveSampleSet: (id: string) => void;
  importFromCompass: (compassEntries: Array<{
    id: string;
    name: string;
    chineseName?: string;
    type?: string;
    year?: number;
    originRegion?: string;
    grams?: number | null;
    vendorId?: string;
    vendorName?: string;
    teaKey?: string;
  }>, setId: string) => void;

  // Set actions
  addSampleSet: (set: SampleSet) => void;
  updateSampleSet: (id: string, updates: Partial<SampleSet>) => void;
  setGiftRecipient: (id: string, name: string, customerId?: string) => void;
  acceptShopBatchName: (id: string) => void;
  removeSampleSet: (id: string) => void;
  discardSampleSet: (id: string) => void;

  // Selection
  setActiveSample: (id: string | null) => void;
  setActiveSet: (id: string | null) => void;

  // Getters
  getSample: (id: string) => TeaSample | undefined;
  getSampleSet: (id: string) => SampleSet | undefined;
  getSamplesForSet: (setId: string) => TeaSample[];
  getSetForSample: (sampleId: string) => SampleSet | undefined;
}

/** True only when the local samples outbox contains work for D1. */
export function selectSampleSyncPending(state: {
  samples: Array<Pick<TeaSample, 'synced'> & { setId?: string }>;
  sampleSets: Array<Pick<SampleSet, 'synced' | 'pendingCreate'> & { id?: string }>;
  sampleTombstones: string[];
  sampleSetTombstones: string[];
}): boolean {
  // A reported conflict waits for the operator, not another timer.
  const waiting = new Set(state.sampleSets.filter(batch => batch.pendingCreate?.conflict).map(batch => batch.id));
  return state.samples.some(sample => !sample.synced && !waiting.has(sample.setId))
    || state.sampleSets.some(batch => !batch.synced && !waiting.has(batch.id))
    || state.sampleTombstones.length > 0
    || state.sampleSetTombstones.length > 0;
}

export function giftRecipientFor(batch: SampleSet | undefined, userId: string | null) {
  if (!userId || batch?.purpose !== 'customer-gifted' || batch.customerUserId !== userId) return undefined;
  return { customerName: batch.customerName, customerId: batch.customerId };
}

export function createSampleStore(storage?: PersistStorage<SampleStoreState>) {
  return create<SampleStoreState>()(
  persist(
    (set, get) => ({
      samples: [],
      sampleSets: [],
      sampleTombstones: [],
      sampleSetTombstones: [],
      accountScopeId: null,
      dataByAccount: {},
      activeSampleId: null,
      activeSetId: null,
      outboxRevision: 0,

      switchAccount: (accountId) => set((state) => {
        if (state.accountScopeId === accountId) return state;
        const dataByAccount = { ...state.dataByAccount };
        if (state.accountScopeId) {
          dataByAccount[state.accountScopeId] = {
            samples: state.samples,
            sampleSets: state.sampleSets,
            sampleTombstones: state.sampleTombstones,
            sampleSetTombstones: state.sampleSetTombstones,
            activeSampleId: state.activeSampleId,
            activeSetId: state.activeSetId,
          };
        } else if (
          accountId &&
          (state.samples.length > 0 || state.sampleSets.length > 0 || dataByAccount[UNSCOPED_LEGACY_ACCOUNT] !== undefined) &&
          !dataByAccount[accountId]
        ) {
          dataByAccount[accountId] = dataByAccount[UNSCOPED_LEGACY_ACCOUNT] ?? {
            samples: state.samples,
            sampleSets: state.sampleSets,
            sampleTombstones: state.sampleTombstones,
            sampleSetTombstones: state.sampleSetTombstones,
            activeSampleId: state.activeSampleId,
            activeSetId: state.activeSetId,
          };
          delete dataByAccount[UNSCOPED_LEGACY_ACCOUNT];
        }
        const target = accountId ? dataByAccount[accountId] : undefined;
        return {
          samples: target?.samples ?? [],
          sampleSets: target?.sampleSets ?? [],
          sampleTombstones: target?.sampleTombstones ?? [],
          sampleSetTombstones: target?.sampleSetTombstones ?? [],
          activeSampleId: target?.activeSampleId ?? null,
          activeSetId: target?.activeSetId ?? null,
          accountScopeId: accountId,
          dataByAccount,
        };
      }),

      reconcileRemote: (accountId, remoteSamples, remoteSets) => {
        let appliedToActiveAccount = false;
        set((state) => {
          const current = state.accountScopeId === accountId
            ? {
                samples: state.samples,
                sampleSets: state.sampleSets,
                sampleTombstones: state.sampleTombstones,
                sampleSetTombstones: state.sampleSetTombstones,
                activeSampleId: state.activeSampleId,
                activeSetId: state.activeSetId,
              }
            : state.dataByAccount[accountId] ?? {
                samples: [], sampleSets: [], sampleTombstones: [], sampleSetTombstones: [], activeSampleId: null, activeSetId: null,
              };
          const deletedSampleIds = new Set(current.sampleTombstones ?? []);
          const deletedSetIds = new Set(current.sampleSetTombstones ?? []);
          const localById = new Map(current.samples.map((sample) => [sample.id, sample]));
          const samplesById = new Map(remoteSamples
            .filter((sample) => !deletedSampleIds.has(sample.id) && !deletedSetIds.has(sample.setId))
            .map((sample) => [sample.id, withLocalOnlySampleFields(sample, localById.get(sample.id))]));
          for (const local of current.samples) {
            if (!local.synced) samplesById.set(local.id, local);
          }
          const samples = Array.from(samplesById.values());

          const setsById = new Map(remoteSets
            .filter((sampleSet) => !deletedSetIds.has(sampleSet.id))
            .map((sampleSet) => [sampleSet.id, sampleSet]));
          const setsWithLocalWork = new Set(samples.filter((sample) => !sample.synced).map((sample) => sample.setId));
          for (const localSet of current.sampleSets) {
            if (localSet.synced !== true || setsWithLocalWork.has(localSet.id)) {
              setsById.set(localSet.id, localSet);
              continue;
            }
            const remote = setsById.get(localSet.id);
            if (remote?.purpose === 'customer-gifted' && localSet.purpose === 'customer-gifted' && localSet.customerUserId) {
              const { customerName, customerId, customerUserId } = localSet;
              setsById.set(localSet.id, { ...remote, customerName, customerId, customerUserId });
            }
          }
          const sampleSets = Array.from(setsById.values()).map((sampleSet) => ({
            ...sampleSet,
            sampleIds: samples.filter((sample) => sample.setId === sampleSet.id).map((sample) => sample.id),
          }));
          const nextAccountData: SampleAccountData = {
            samples,
            sampleSets,
            sampleTombstones: current.sampleTombstones ?? [],
            sampleSetTombstones: current.sampleSetTombstones ?? [],
            activeSampleId: samples.some((sample) => sample.id === current.activeSampleId) ? current.activeSampleId : null,
            activeSetId: sampleSets.some((sampleSet) => sampleSet.id === current.activeSetId) ? current.activeSetId : null,
          };
          const dataByAccount = { ...state.dataByAccount, [accountId]: nextAccountData };
          if (state.accountScopeId !== accountId) return { dataByAccount };
          appliedToActiveAccount = true;
          return { ...nextAccountData, dataByAccount };
        });
        return appliedToActiveAccount;
      },

      clearRemoteTombstones: (accountId, sampleIds, sampleSetIds) => {
        if (get().accountScopeId !== accountId) return false;
        const sampleIdSet = new Set(sampleIds);
        const sampleSetIdSet = new Set(sampleSetIds);
        set((state) => ({
          sampleTombstones: state.sampleTombstones.filter((id) => !sampleIdSet.has(id)),
          sampleSetTombstones: state.sampleSetTombstones.filter((id) => !sampleSetIdSet.has(id)),
          dataByAccount: {
            ...state.dataByAccount,
            [accountId]: {
              samples: state.samples,
              sampleSets: state.sampleSets,
              sampleTombstones: state.sampleTombstones.filter((id) => !sampleIdSet.has(id)),
              sampleSetTombstones: state.sampleSetTombstones.filter((id) => !sampleSetIdSet.has(id)),
              activeSampleId: state.activeSampleId,
              activeSetId: state.activeSetId,
            },
          },
        }));
        return true;
      },

      adoptRemoteSample: (accountId, localId, remote, expectedUpdatedAt) => {
        if (get().accountScopeId !== accountId) return false;
        set((state) => {
          const local = state.samples.find((sample) => sample.id === localId);
          if (!local) return state;
          const existingCanonical = state.samples.find((sample) => sample.id === remote.id && sample.id !== localId && !sample.synced);
          const canonical = existingCanonical
            ? { ...existingCanonical, setId: remote.setId, accountId, synced: false,
                tastings: Array.from(new Map([...local.tastings, ...existingCanonical.tastings].map((tasting) => [tasting.id, tasting])).values()) }
            : local.updatedAt === expectedUpdatedAt
              ? { ...withLocalOnlySampleFields(remote, local), tastings: local.tastings, synced: false }
              : { ...local, id: remote.id, setId: remote.setId, accountId, synced: false };
          return {
            samples: [...state.samples.filter((sample) => sample.id !== localId && sample.id !== remote.id), canonical],
            activeSampleId: state.activeSampleId === localId ? remote.id : state.activeSampleId,
            sampleSets: state.sampleSets.map((sampleSet) => ({ ...sampleSet,
              sampleIds: sampleSet.sampleIds.filter((id) => id !== localId && id !== remote.id)
                .concat(sampleSet.id === remote.setId ? [remote.id] : []),
            })),
          };
        });
        return true;
      },

      markRemoteCommitted: (accountId, sampleIds, sampleSetIds) => {
        if (get().accountScopeId !== accountId) return false;
        const sampleIdSet = new Set(sampleIds);
        const sampleSetIdSet = new Set(sampleSetIds);
        set((state) => ({
          samples: state.samples.map((sample) => sampleIdSet.has(sample.id)
            ? { ...sample, accountId, synced: true }
            : sample),
          sampleSets: state.sampleSets.map((sampleSet) => sampleSetIdSet.has(sampleSet.id)
            ? { ...sampleSet, accountId, synced: true, pendingCreate: undefined }
            : sampleSet),
        }));
        return true;
      },

      addSample: (sample) =>
        set((state) => ({
          samples: [sample, ...state.samples],
          outboxRevision: state.outboxRevision + 1,
        })),

      updateSample: (id, updates) =>
        set((state) => ({
          samples: state.samples.map((s) =>
            s.id === id ? { ...s, ...updates, updatedAt: new Date().toISOString(), synced: false } : s
          ),
          outboxRevision: state.outboxRevision + 1,
        })),

      removeSample: (id) =>
        set((state) => {
          const sample = state.samples.find((s) => s.id === id);
          const tombstone = sample?.accountId === state.accountScopeId ? id : null;
          return {
            samples: state.samples.filter((s) => s.id !== id),
            sampleSets: state.sampleSets.map((ss) =>
              ss.id === sample?.setId
                ? { ...ss, sampleIds: ss.sampleIds.filter((sid) => sid !== id) }
                : ss
            ),
            activeSampleId: state.activeSampleId === id ? null : state.activeSampleId,
            sampleTombstones: tombstone
              ? Array.from(new Set([...state.sampleTombstones, tombstone]))
              : state.sampleTombstones,
            outboxRevision: state.outboxRevision + 1,
          };
        }),

      addTasting: (sampleId, tasting) =>
        set((state) => ({
          samples: state.samples.map((s) =>
            s.id === sampleId
              ? {
                  ...s,
                  tastings: [...s.tastings, tasting],
                  status: hasBeenTasted(s) ? s.status : 'tasted',
                  updatedAt: new Date().toISOString(),
                  synced: false,
                }
              : s
          ),
          outboxRevision: state.outboxRevision + 1,
        })),

      updateSampleStatus: (id, status) =>
        set((state) => ({
          samples: state.samples.map((s) =>
            s.id === id ? { ...s, status, updatedAt: new Date().toISOString(), synced: false } : s
          ),
          outboxRevision: state.outboxRevision + 1,
        })),

      bulkUpdateStatus: (ids, status) => {
        const idSet = new Set(ids);
        set((state) => ({
          samples: state.samples.map((s) =>
            idSet.has(s.id) ? { ...s, status, updatedAt: new Date().toISOString(), synced: false } : s
          ),
          outboxRevision: state.outboxRevision + 1,
        }));
      },

      addSampleSet: (sampleSet) =>
        set((state) => ({
          sampleSets: [{ ...sampleSet, synced: sampleSet.synced ?? false }, ...state.sampleSets],
          outboxRevision: state.outboxRevision + 1,
        })),

      // Keep the label on this device without dirtying the batch or racing a pending save.
      setGiftRecipient: (id, name, customerId) =>
        set((state) => {
          const { activeAccountId, activeUserId } = useAppStore.getState();
          if (!activeUserId || !activeAccountId || state.accountScopeId !== activeAccountId) return state;
          return {
            sampleSets: state.sampleSets.map((batch) =>
              batch.id === id && batch.purpose === 'customer-gifted'
                ? { ...batch, customerUserId: activeUserId, customerName: name, customerId }
                : batch
            ),
          };
        }),

      acceptShopBatchName: (id) => {
        const { activeUserId, activeAccountId } = useAppStore.getState();
        const pending = get().getSampleSet(id)?.pendingCreate;
        const name = pending?.conflict?.shopName;
        if (!activeUserId || activeAccountId !== get().accountScopeId || pending?.userId !== activeUserId || name === undefined) return;
        // Confirm the name through the same guarded POST. Never PUT the draft name.
        get().updateSampleSet(id, { name, pendingCreate: { userId: activeUserId, request: { ...pending.request, name } } });
      },

      updateSampleSet: (id, updates) =>
        set((state) => ({
          sampleSets: state.sampleSets.map((ss) =>
            ss.id === id ? { ...ss, ...updates, updatedAt: new Date().toISOString(), synced: false } : ss
          ),
          outboxRevision: state.outboxRevision + 1,
        })),

      removeSampleSet: (id) =>
        set((state) => {
          const sampleSet = state.sampleSets.find((ss) => ss.id === id);
          const idsToRemove = new Set(sampleSet?.sampleIds || []);
          const tombstone = sampleSet?.accountId === state.accountScopeId ? id : null;
          return {
            sampleSets: state.sampleSets.filter((ss) => ss.id !== id),
            samples: state.samples.filter((s) => !idsToRemove.has(s.id)),
            activeSetId: state.activeSetId === id ? null : state.activeSetId,
            activeSampleId:
              state.activeSampleId && idsToRemove.has(state.activeSampleId)
                ? null
                : state.activeSampleId,
            sampleSetTombstones: tombstone
              ? Array.from(new Set([...state.sampleSetTombstones, tombstone]))
              : state.sampleSetTombstones,
            outboxRevision: state.outboxRevision + 1,
          };
        }),

      discardSampleSet: (id) =>
        set((state) => {
          const sampleSet = state.sampleSets.find((candidate) => candidate.id === id);
          const idsToRemove = new Set([
            ...(sampleSet?.sampleIds ?? []),
            ...state.samples.filter((sample) => sample.setId === id).map((sample) => sample.id),
          ]);
          return {
            sampleSets: state.sampleSets.filter((candidate) => candidate.id !== id),
            samples: state.samples.filter((sample) => sample.setId !== id && !idsToRemove.has(sample.id)),
            activeSetId: state.activeSetId === id ? null : state.activeSetId,
            activeSampleId: state.activeSampleId && idsToRemove.has(state.activeSampleId) ? null : state.activeSampleId,
            sampleSetTombstones: state.accountScopeId
              ? Array.from(new Set([...state.sampleSetTombstones, id]))
              : state.sampleSetTombstones,
            outboxRevision: state.outboxRevision + 1,
          };
        }),

      archiveSampleSet: (id) => {
        set((state) => ({
          sampleSets: state.sampleSets.map((ss) =>
            ss.id === id ? { ...ss, archived: true, updatedAt: new Date().toISOString(), synced: false } : ss
          ),
          activeSetId: state.activeSetId === id ? null : state.activeSetId,
          outboxRevision: state.outboxRevision + 1,
        }));
      },

      importFromCompass: (compassEntries, setId) => {
        const now = new Date().toISOString();
        const newSamples: TeaSample[] = compassEntries.map((ce) => ({
          id: crypto.randomUUID(),
          name: ce.name,
          chineseName: ce.chineseName,
          type: ce.type as any,
          year: ce.year,
          originRegion: ce.originRegion,
          sourceId: ce.vendorId,
          sourceName: ce.vendorName,
          teaKey: ce.teaKey,
          compassEntryId: ce.id,
          setId,
          tastings: [],
          status: 'untasted' as const,
          grams: ce.grams ?? null,
          photos: [],
          createdAt: now,
          updatedAt: now,
          createdBy: 'admin' as const,
          synced: false,
        }));
        set((state) => {
          return {
            samples: [...newSamples, ...state.samples],
            sampleSets: state.sampleSets.map((ss) =>
              ss.id === setId
                ? { ...ss, sampleIds: [...ss.sampleIds, ...newSamples.map((s) => s.id)], updatedAt: now, synced: false }
                : ss
            ),
            outboxRevision: state.outboxRevision + 1,
          };
        });
      },

      setActiveSample: (id) => set({ activeSampleId: id }),
      setActiveSet: (id) => set({ activeSetId: id }),

      getSample: (id) => get().samples.find((s) => s.id === id),
      getSampleSet: (id) => get().sampleSets.find((ss) => ss.id === id),
      getSamplesForSet: (setId) => get().samples.filter((s) => s.setId === setId),
      getSetForSample: (sampleId) => {
        const sample = get().samples.find((s) => s.id === sampleId);
        return sample ? get().sampleSets.find((ss) => ss.id === sample.setId) : undefined;
      },
    }),
    {
      name: 'teajia-samples',
      version: 1,
      migrate: (persisted) => persisted,
      ...(storage ? { storage } : {}),
      merge: mergeSamplePersistedState,
      partialize: (state) => {
        const dataByAccount = { ...state.dataByAccount };
        if (state.accountScopeId) {
          dataByAccount[state.accountScopeId] = {
            samples: state.samples,
            sampleSets: state.sampleSets,
            sampleTombstones: state.sampleTombstones,
            sampleSetTombstones: state.sampleSetTombstones,
            activeSampleId: state.activeSampleId,
            activeSetId: state.activeSetId,
          };
        }
        return {
          samples: state.samples,
          sampleSets: state.sampleSets,
          sampleTombstones: state.sampleTombstones,
          sampleSetTombstones: state.sampleSetTombstones,
          accountScopeId: state.accountScopeId,
          dataByAccount,
        };
      },
    }
  )
  );
}

const createdSampleStore = createSampleStore();

function mergeSamplePersistedState(
  persistedState: unknown,
  currentState: SampleStoreState,
): SampleStoreState {
  const persisted = (persistedState ?? {}) as Partial<SampleStoreState>;
  const activeAccountId = useAppStore.getState().activeAccountId;
  const dataByAccount = { ...(persisted.dataByAccount ?? {}) };
  const facade: SampleAccountData = {
    samples: persisted.samples ?? [],
    sampleSets: persisted.sampleSets ?? [],
    sampleTombstones: persisted.sampleTombstones ?? [],
    sampleSetTombstones: persisted.sampleSetTombstones ?? [],
    activeSampleId: persisted.activeSampleId ?? null,
    activeSetId: persisted.activeSetId ?? null,
  };
  const isUnscopedLegacy = persisted.accountScopeId == null && Object.keys(dataByAccount).length === 0;
  if (isUnscopedLegacy && (facade.samples.length > 0 || facade.sampleSets.length > 0)) {
    dataByAccount[UNSCOPED_LEGACY_ACCOUNT] = facade;
  }
  let target = activeAccountId ? dataByAccount[activeAccountId] : undefined;
  if (!target && activeAccountId && persisted.accountScopeId === activeAccountId) target = facade;
  if (!target && activeAccountId && dataByAccount[UNSCOPED_LEGACY_ACCOUNT]) {
    target = dataByAccount[UNSCOPED_LEGACY_ACCOUNT];
    dataByAccount[activeAccountId] = target;
    delete dataByAccount[UNSCOPED_LEGACY_ACCOUNT];
  }
  return {
    ...currentState,
    ...persisted,
    samples: target?.samples ?? [],
    sampleSets: target?.sampleSets ?? [],
    sampleTombstones: target?.sampleTombstones ?? [],
    sampleSetTombstones: target?.sampleSetTombstones ?? [],
    activeSampleId: target?.activeSampleId ?? null,
    activeSetId: target?.activeSetId ?? null,
    accountScopeId: activeAccountId,
    dataByAccount,
  };
}


/**
 * One store per page, however many times this module is evaluated.
 *
 * Vite serves a hot-updated module under a new URL (`?t=<timestamp>`), so a
 * second evaluation is a second store with its own empty state. The app keeps
 * whichever copy it loaded first; anything reaching the module by its plain
 * path afterwards gets the other one, writes into it, and watches the screen
 * not change. Binding the store to the page rather than to the module
 * evaluation makes every copy the same store.
 */
const USESAMPLESTORE_KEY = '__teajia_useSampleStore';
type UseSampleStoreHandle = typeof createdSampleStore;
const useSampleStoreScope = globalThis as unknown as Record<string, UseSampleStoreHandle | undefined>;
/**
 * Fields the server never stores: which physical holding a portion came from,
 * and the bookkeeping that makes a sample use safe to retry (the pending
 * movement's idempotency key, quantity and expected balance, and the movement
 * once it completed). A synced sample used to be replaced wholesale by the
 * server's copy, which dropped all of them, so a retry after a lost response
 * minted a new key and could take the same grams off the shelf twice.
 */
const LOCAL_ONLY_SAMPLE_FIELDS = [
  'inventoryHoldingProductId', 'lastHoldingUseAt',
  'holdingUsePendingIdempotencyKey', 'holdingUsePendingQuantity',
  'holdingUsePendingExpectedBalance', 'holdingUsePendingProductId', 'holdingUsePendingSource',
  'completedHoldingMovement',
] as const satisfies ReadonlyArray<keyof TeaSample>;

export function withLocalOnlySampleFields(remote: TeaSample, local: TeaSample | undefined): TeaSample {
  if (!local) return remote;
  const kept: Partial<TeaSample> = {};
  for (const field of LOCAL_ONLY_SAMPLE_FIELDS) {
    if (local[field] !== undefined && remote[field] === undefined) (kept as Record<string, unknown>)[field] = local[field];
  }
  return { ...remote, ...kept };
}

export const useSampleStore: UseSampleStoreHandle =
  useSampleStoreScope[USESAMPLESTORE_KEY] ?? (useSampleStoreScope[USESAMPLESTORE_KEY] = createdSampleStore);
