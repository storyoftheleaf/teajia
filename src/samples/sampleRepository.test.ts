import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleRepository, sampleFromApi, sampleSetFromApi } from './sampleRepository';
import { ApiError, api, type SampleSetApiRow, type SampleSetApiWrite } from '../lib/api';
import { createJSONStorage } from 'zustand/middleware';
import { useAppStore } from '../lib/store';
import { useTeaCompassStore } from '../lib/teaCompassStore';
import * as compass from '../lib/teaCompassSync';
import { createSampleStore, selectSampleSyncPending, useSampleStore } from './sampleStore';
import { createEmptySample, createEmptySampleSet } from './types';

const remoteSet = {
  id: 'server-set', account_id: 'acct-a', name: 'Spring requests', source_id: 'vendor-1',
  source_name: 'Wuyi vendor', purpose: 'sourcing', notes: 'Fresh arrivals', shared_with: ['member-1'],
  panel_account_ids: [], created_at: '2026-03-01 10:00:00', updated_at: '2026-03-02 10:00:00',
  archived: false,
};
const remoteSample = {
  id: 'server-sample', account_id: 'acct-a', name: 'Rou Gui', chinese_name: '肉桂', type: 'Oolong',
  origin_region: 'Wuyishan', source_id: 'vendor-1', source_name: 'Wuyi vendor', product_id: 'product-1',
  compass_entry_id: 'compass-1', set_id: 'server-set', status: 'untasted', grams: 8, notes: 'Floral',
  photos: ['photo.jpg'], created_at: '2026-03-01 10:00:00', updated_at: '2026-03-02 10:00:00',
  created_by: 'admin',
  tastings: [],
};

describe('sample repository', () => {
  beforeEach(() => {
    useSampleStore.setState({
      samples: [], sampleSets: [], activeSampleId: null, activeSetId: null,
      sampleTombstones: [], sampleSetTombstones: [],
      accountScopeId: null, dataByAccount: {},
    });
  });

  it.each(['unchanged', 'renamed', 'first supplier', 'lost supplier reply', 'missed supplier request'])(
    'confirms the batch after reloading a lost reply (%s)', async scenario => {
    const previous = useAppStore.getState();
    const library = useTeaCompassStore.getState();
    useAppStore.setState({ activeAccountId: 'acct-a', activeUserId: 'mei' });
    useTeaCompassStore.setState({ accountScopeId: 'acct-a', userScopeId: 'mei' });
    let stored: string | null = null;
    const reload = () => createSampleStore(createJSONStorage<ReturnType<typeof useSampleStore.getState>>(() => ({
      getItem: () => stored, setItem: (_key, value) => { stored = value; }, removeItem: () => { stored = null; },
    })));
    const batches = new Map<string, SampleSetApiRow>();
    const remote = {
      sampleSets: {
        list: async () => ({ sets: [...batches.values()] }),
        create: vi.fn(async (write: SampleSetApiWrite) => {
          const id = write.id!;
          const saved = batches.get(id);
          if (saved && saved.source_id !== write.source_id) throw new ApiError('Conflict', 409);
          if (saved && saved.name !== write.name) throw new ApiError('Conflict', 409, { shop_name: saved.name });
          const row = saved ?? { ...write, id, name: write.name!, purpose: 'sourcing', user_id: 'mei',
            account_id: 'acct-a', created_at: 'now', updated_at: 'now' };
          batches.set(id, row);
          if (id === 'batch' && !saved) throw new Error('Lost reply');
          return row;
        }),
        update: vi.fn(async (id: string, write: SampleSetApiWrite) => Object.assign(batches.get(id)!, write)),
        remove: vi.fn(),
      },
      samples: { list: async () => ({ samples: [] }), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
    };
    const repository = (store: typeof useSampleStore) => createSampleRepository({ store, remote, isReady: () => true });
    try {
      const first = reload();
      first.getState().switchAccount('acct-a');
      first.getState().addSampleSet({ ...createEmptySampleSet(), id: 'batch', name: 'Original' });
      await expect(repository(first).sync('acct-a')).rejects.toThrow('Lost reply');
      const saved = batches.get('batch')!;
      if (scenario === 'renamed') saved.name = 'New shop name';
      if (scenario.includes('supplier')) first.getState().updateSampleSet('batch', { sourceId: 'vendor', sourceName: 'Wuyi' });
      let store = reload();
      const sync = () => repository(store).sync('acct-a');
      useTeaCompassStore.setState({ userScopeId: 'other' });
      await sync();
      expect(remote.sampleSets.create).toHaveBeenCalledTimes(1);
      expect(remote.sampleSets.update).not.toHaveBeenCalled();
      useTeaCompassStore.setState({ userScopeId: 'mei' });
      if (scenario === 'lost supplier reply' || scenario === 'missed supplier request') {
        remote.sampleSets.update.mockImplementationOnce(async (_id, edits) => {
          if (scenario === 'lost supplier reply') Object.assign(saved, edits);
          throw new Error('Lost update');
        });
        await expect(sync()).rejects.toThrow('Lost update');
        store = reload();
      }
      await sync();
      expect(remote.sampleSets.create.mock.calls[1][0]).toEqual(remote.sampleSets.create.mock.calls[0][0]);
      if (scenario === 'renamed') {
        store.getState().addSampleSet({ ...createEmptySampleSet(), id: 'other', name: 'Another batch' });
        await sync();
        expect(batches.get('other')?.name).toBe('Another batch');
        expect(remote.sampleSets.create).toHaveBeenCalledTimes(3);
        expect(saved.name).toBe('New shop name');
        expect(store.getState().getSampleSet('batch')).toMatchObject({ name: 'Original', synced: false });
        expect(selectSampleSyncPending(store.getState())).toBe(false);
        useAppStore.setState({ activeUserId: 'other' });
        store.getState().acceptShopBatchName('batch');
        expect(store.getState().getSampleSet('batch')?.name).toBe('Original');
        useAppStore.setState({ activeUserId: 'mei' });
        store.getState().acceptShopBatchName('batch');
        expect(selectSampleSyncPending(store.getState())).toBe(true);
        await sync();
        expect(remote.sampleSets.update).not.toHaveBeenCalled();
        expect(batches.size).toBe(2);
      } else if (scenario.includes('supplier')) {
        expect(remote.sampleSets.update).toHaveBeenCalledTimes(scenario === 'missed supplier request' ? 2 : 1);
        expect(remote.sampleSets.update).toHaveBeenLastCalledWith('batch',
          { source_id: 'vendor', source_name: 'Wuyi' }, expect.anything());
        expect(saved.source_id).toBe('vendor');
        if (scenario === 'lost supplier reply') expect(remote.sampleSets.create.mock.calls[2][0]).toMatchObject({
          id: 'batch', name: 'Original', source_id: 'vendor', source_name: 'Wuyi',
        });
      } else {
        expect(remote.sampleSets.update).not.toHaveBeenCalled();
      }
      expect(store.getState().getSampleSet('batch')).toMatchObject({ name: saved.name, synced: true });
      store.getState().updateSampleSet('batch', { name: 'Intentional rename' });
      await sync();
      expect(saved.name).toBe('Intentional rename');
    } finally {
      useAppStore.setState(previous);
      useTeaCompassStore.setState(library);
    }
  });

  it('omits unweighed grams on create and edit, while sending zero and fractional measurements', async () => {
    const row = { ...remoteSample, grams: null };
    const remote = {
      sampleSets: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: { list: vi.fn(), create: vi.fn().mockResolvedValue(row), update: vi.fn().mockResolvedValue(row), remove: vi.fn() },
    };
    const repository = createSampleRepository({ remote });
    const portion = createEmptySample(remoteSet.id);
    expect((await repository.createSample(portion)).grams).toBeNull();
    expect(remote.samples.create.mock.calls[0][0]).not.toHaveProperty('grams');
    await repository.updateSample(row.id, { name: 'Updated', grams: null });
    expect(remote.samples.update.mock.calls[0][1]).toEqual({ name: 'Updated' });
    await repository.updateSample(row.id, { grams: 0 });
    await repository.updateSample(row.id, { grams: 8.25 });
    expect(remote.samples.update.mock.calls.slice(1).map(([, write]) => write)).toEqual([{ grams: 0 }, { grams: 8.25 }]);
  });

  it.each([{ invitations: [] as string[] }, { invitations: ['panel-a'] }])('sends an empty list only to clear existing invitations $invitations', async ({ invitations }) => {
    const set = { ...remoteSet, panel_account_ids: invitations };
    const remote = {
      sampleSets: { list: vi.fn(async () => ({ sets: [set] })), update: vi.fn().mockResolvedValue(set), create: vi.fn(), remove: vi.fn() },
      samples: { list: vi.fn(async () => ({ samples: [] })), update: vi.fn(), create: vi.fn(), remove: vi.fn() },
    };
    const repository = createSampleRepository({ remote, isReady: () => true });
    useSampleStore.getState().switchAccount('acct-a');
    await repository.hydrate('acct-a');
    useSampleStore.getState().updateSampleSet(set.id, { name: 'Renamed', panelAccountIds: [] });
    await repository.sync('acct-a');
    const [, write] = remote.sampleSets.update.mock.calls[0];
    expect(write.name).toBe('Renamed');
    if (invitations.length) expect(write.panel_account_ids).toEqual([]);
    else expect(write).not.toHaveProperty('panel_account_ids');
  });

  it('preserves the Library measurement when importing portions without inventing a weight', () => {
    const store = useSampleStore.getState();
    store.switchAccount('acct-a');
    store.importFromCompass([
      { id: 'tea-1', name: 'Not weighed' },
      { id: 'tea-2', name: 'Empty', grams: 0 },
      { id: 'tea-3', name: 'Measured', grams: 8.25 },
    ], remoteSet.id);
    expect(useSampleStore.getState().samples.map(s => [s.name, s.grams])).toEqual([
      ['Not weighed', null], ['Empty', 0], ['Measured', 8.25],
    ]);
  });

  it('leaves the first compass read to useCompassSync on clean boot, but refreshes on standalone sync', async () => {
    const hydrate = vi.spyOn(compass, 'hydrateCompassEntries').mockResolvedValue();
    vi.spyOn(api.sampleSets, 'list').mockResolvedValue({ sets: [] });
    vi.spyOn(api.samples, 'list').mockResolvedValue({ samples: [] });
    try {
      useSampleStore.getState().switchAccount('acct-a');
      const repository = createSampleRepository({ isReady: () => true });
      await repository.boot('acct-a');
      expect(hydrate).not.toHaveBeenCalled();
      await repository.sync('acct-a');
      expect(hydrate).toHaveBeenCalledExactlyOnceWith('acct-a');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('reads each remote list once for a clean sync and still refreshes on the next sync', async () => {
    let name = 'First server name';
    const remote = {
      sampleSets: { list: vi.fn(async () => ({ sets: [remoteSet] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: { list: vi.fn(async () => ({ samples: [{ ...remoteSample, name }] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
    };
    useSampleStore.getState().switchAccount('acct-a');
    const repository = createSampleRepository({ remote, isReady: () => true });
    expect(await repository.sync('acct-a')).toEqual({ status: 'synced' });
    expect(remote.sampleSets.list).toHaveBeenCalledTimes(1);
    expect(remote.samples.list).toHaveBeenCalledTimes(1);
    expect(useSampleStore.getState().getSample(remoteSample.id)?.name).toBe(name);

    name = 'Changed by another session';
    expect(await repository.sync('acct-a')).toEqual({ status: 'synced' });
    expect(remote.sampleSets.list).toHaveBeenCalledTimes(2);
    expect(remote.samples.list).toHaveBeenCalledTimes(2);
    expect(useSampleStore.getState().getSample(remoteSample.id)?.name).toBe(name);
    expect(remote.samples.create).not.toHaveBeenCalled();
    expect(remote.samples.update).not.toHaveBeenCalled();
  });

  it('boots with one authoritative pair and reads fresh data on a later standalone sync', async () => {
    let name = 'Boot server name';
    const remote = {
      sampleSets: { list: vi.fn(async () => ({ sets: [remoteSet] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: { list: vi.fn(async () => ({ samples: [{ ...remoteSample, name }] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
    };
    useSampleStore.getState().switchAccount('acct-a');
    const repository = createSampleRepository({ remote, isReady: () => true });
    expect(await repository.boot('acct-a')).toEqual({ status: 'synced' });
    expect(remote.sampleSets.list).toHaveBeenCalledTimes(1);
    expect(remote.samples.list).toHaveBeenCalledTimes(1);
    expect(useSampleStore.getState().getSample(remoteSample.id)?.name).toBe(name);
    name = 'Changed after boot';
    expect(await repository.sync('acct-a')).toEqual({ status: 'synced' });
    expect(remote.sampleSets.list).toHaveBeenCalledTimes(2);
    expect(remote.samples.list).toHaveBeenCalledTimes(2);
    expect(useSampleStore.getState().getSample(remoteSample.id)?.name).toBe(name);
    expect(remote.sampleSets.create).not.toHaveBeenCalled();
    expect(remote.samples.create).not.toHaveBeenCalled();
    expect(remote.samples.update).not.toHaveBeenCalled();
  });

  it('boot preserves delete intent when a pending row appears after hydration', async () => {
    let reads = 0;
    let removed = false;
    const remote = {
      sampleSets: { list: vi.fn(async () => ({ sets: [remoteSet] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: {
        list: vi.fn(async () => ({ samples: ++reads === 1 || removed ? [] : [remoteSample] })),
        create: vi.fn(), update: vi.fn(), remove: vi.fn(async () => { removed = true; return { success: true as const }; }),
      },
    };
    useSampleStore.getState().switchAccount('acct-a');
    useSampleStore.setState({ sampleTombstones: [remoteSample.id] });
    expect(await createSampleRepository({ remote, isReady: () => true }).boot('acct-a')).toEqual({ status: 'synced' });
    expect(remote.samples.remove).toHaveBeenCalledExactlyOnceWith(remoteSample.id, expect.anything());
    expect(remote.samples.list).toHaveBeenCalledTimes(3);
    expect(remote.sampleSets.list).toHaveBeenCalledTimes(3);
    expect(removed).toBe(true);
    expect(useSampleStore.getState().sampleTombstones).toEqual([]);
  });

  it('rereads after adding a missing tasting even when its sample is already synced', async () => {
    const tasting = { id: 'new-tasting', sample_id: remoteSample.id, account_id: 'acct-a', taster_id: 'admin', tasting: {}, verdict: 'neutral', would_buy: false, created_at: 'now' };
    let written = false;
    const remote = {
      sampleSets: { list: vi.fn(async () => ({ sets: [remoteSet] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: {
        list: vi.fn(async () => ({ samples: [{ ...remoteSample, tastings: written ? [tasting] : [] }] })),
        create: vi.fn(), update: vi.fn(), remove: vi.fn(),
        addTasting: vi.fn(async () => { written = true; return tasting; }),
      },
    };
    useSampleStore.getState().switchAccount('acct-a');
    const repository = createSampleRepository({ remote, isReady: () => true });
    await repository.hydrate('acct-a');
    const sample = useSampleStore.getState().getSample(remoteSample.id)!;
    useSampleStore.setState({ samples: [{ ...sample, tastings: [{ id: tasting.id, tasterId: 'admin', tasting: {}, verdict: 'neutral', wouldBuy: false, createdAt: 'now' }] }] });
    remote.samples.list.mockClear();
    remote.sampleSets.list.mockClear();
    expect(await repository.sync('acct-a')).toEqual({ status: 'synced' });
    expect(remote.samples.addTasting).toHaveBeenCalledTimes(1);
    expect(remote.samples.list).toHaveBeenCalledTimes(2);
    expect(remote.sampleSets.list).toHaveBeenCalledTimes(2);
    expect(useSampleStore.getState().getSample(remoteSample.id)?.tastings.map(item => item.id)).toEqual([tasting.id]);
  });

  it('adapts D1 snake_case rows into synced client models', () => {
    const sample = sampleFromApi({ ...remoteSample, status: 'requested', created_by: 'customer' });
    const set = sampleSetFromApi(remoteSet, [sample]);

    expect(sample).toMatchObject({
      id: 'server-sample', accountId: 'acct-a', chineseName: '肉桂', originRegion: 'Wuyishan',
      sourceId: 'vendor-1', productId: 'product-1', compassEntryId: 'compass-1', setId: 'server-set',
      photos: ['photo.jpg'], createdAt: '2026-03-01 10:00:00', synced: true,
      status: 'requested', createdBy: 'customer',
    });
    expect(set).toMatchObject({
      id: 'server-set', accountId: 'acct-a', sourceName: 'Wuyi vendor',
      sharedWith: ['member-1'], sampleIds: ['server-sample'], synced: true,
      archived: false,
    });
  });

  it('uses typed remote CRUD boundaries and returns server identities', async () => {
    const remote = {
      sampleSets: {
        list: vi.fn(),
        create: vi.fn().mockResolvedValue(remoteSet),
        update: vi.fn().mockResolvedValue({ ...remoteSet, name: 'Updated' }),
        remove: vi.fn().mockResolvedValue({ success: true as const }),
      },
      samples: {
        list: vi.fn(),
        create: vi.fn().mockResolvedValue(remoteSample),
        update: vi.fn().mockResolvedValue({ ...remoteSample, grams: 12 }),
        remove: vi.fn().mockResolvedValue({ success: true as const }),
      },
    };
    const repository = createSampleRepository({ remote, isReady: () => true });

    const createdSet = await repository.createSet({ ...createEmptySampleSet(), id: 'local-set', name: 'Spring requests' });
    const createdSample = await repository.createSample({ ...createEmptySample('server-set'), id: 'local-sample', name: 'Rou Gui' });
    expect(remote.sampleSets.create).toHaveBeenCalledWith(expect.objectContaining({ id: 'local-set', source_name: undefined }));
    expect(remote.samples.create).toHaveBeenCalledWith(expect.objectContaining({ id: 'local-sample', set_id: 'server-set' }));
    expect(createdSet.id).toBe('server-set');
    expect(createdSample.id).toBe('server-sample');
    expect((await repository.updateSet('server-set', { name: 'Updated' })).name).toBe('Updated');
    expect((await repository.updateSample('server-sample', { grams: 12 })).grams).toBe(12);
    expect(remote.sampleSets.update).toHaveBeenCalledWith('server-set', { name: 'Updated' });
    expect(remote.samples.update).toHaveBeenCalledWith('server-sample', { grams: 12 });
    await repository.removeSample('server-sample');
    await repository.removeSet('server-set');
    expect(remote.samples.remove).toHaveBeenCalledWith('server-sample');
    expect(remote.sampleSets.remove).toHaveBeenCalledWith('server-set');
  });

  it('preserves pending edits when a draft resolves to an already dirty canonical sample', () => {
    useSampleStore.getState().switchAccount('acct-a');
    useSampleStore.getState().addSample({ ...createEmptySample('draft-set'), id: 'draft', updatedAt: 'draft-time' });
    useSampleStore.getState().addSample({ ...createEmptySample('server-set'), id: 'canonical', notes: 'Unsaved owner note', updatedAt: 'local-time' });
    useSampleStore.getState().adoptRemoteSample('acct-a', 'draft', { ...createEmptySample('server-set'), id: 'canonical', notes: 'Server note', updatedAt: 'server-time' }, 'draft-time');
    expect(useSampleStore.getState().samples).toHaveLength(1);
    expect(useSampleStore.getState().samples[0]).toMatchObject({ id: 'canonical', notes: 'Unsaved owner note', updatedAt: 'local-time', synced: false });
  });

  it.each(['sync', 'boot'] as const)('%s adopts reused sample identity and sends pending tastings to the canonical row', async (operation) => {
    useSampleStore.getState().switchAccount('acct-a');
    const set = { ...createEmptySampleSet(), id: 'draft-set' };
    const sample = { ...createEmptySample(set.id), id: 'draft-sample', compassEntryId: 'compass-1',
      tastings: [{ id: 'taste-1', tasterId: 'admin', tasting: {}, verdict: 'neutral' as const, wouldBuy: false, createdAt: 'now' }] };
    useSampleStore.getState().addSampleSet(set);
    useSampleStore.getState().addSample(sample);
    const tastingRow = { id: 'taste-1', sample_id: 'server-sample', account_id: 'acct-a', taster_id: 'admin', tasting: {}, verdict: 'neutral', would_buy: false, created_at: 'now' };
    const remote = {
      sampleSets: { list: vi.fn().mockResolvedValue({ sets: [remoteSet] }), create: vi.fn().mockResolvedValue({ ...remoteSet, id: 'draft-set' }), update: vi.fn(), remove: vi.fn() },
      samples: { list: vi.fn().mockResolvedValue({ samples: [remoteSample] }), create: vi.fn().mockResolvedValue(remoteSample), update: vi.fn(), remove: vi.fn(), addTasting: vi.fn().mockResolvedValue(tastingRow) },
    };
    await createSampleRepository({ remote, isReady: () => true })[operation]('acct-a');
    expect(remote.sampleSets.create).not.toHaveBeenCalled();
    expect(remote.samples.addTasting).toHaveBeenCalledWith('server-sample', expect.objectContaining({ id: 'taste-1' }), expect.anything());
    expect(useSampleStore.getState().samples.map((item) => item.id)).toEqual(['server-sample']);
    expect(useSampleStore.getState().samples[0].setId).toBe('server-set');
  });

  it.each(['hydrate', 'boot'] as const)('%s waits for account/token readiness and rejects a stale account response', async (operation) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const remote = {
      sampleSets: { list: vi.fn(async () => { await gate; return { sets: [remoteSet] }; }), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: { list: vi.fn(async () => { await gate; return { samples: [remoteSample] }; }), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
    };
    let ready = false;
    const repository = createSampleRepository({ remote, isReady: (accountId) => ready && accountId === 'acct-a' });
    useSampleStore.getState().switchAccount('acct-a');

    expect(await repository[operation]('acct-a')).toEqual({ status: 'not-ready' });
    expect(remote.samples.list).not.toHaveBeenCalled();

    ready = true;
    const hydration = repository[operation]('acct-a');
    useSampleStore.getState().switchAccount('acct-b');
    release();
    expect(await hydration).toEqual({ status: 'stale' });
    expect(useSampleStore.getState().samples).toEqual([]);
    useSampleStore.getState().switchAccount('acct-a');
    expect(useSampleStore.getState().samples).toEqual([]);
  });

  it.each(['hydrate', 'boot'] as const)('%s discards responses after token readiness changes or a newer operation starts', async (operation) => {
    const releases: Array<() => void> = [];
    const responses = [
      { sets: [{ ...remoteSet, name: 'Older' }] },
      { sets: [{ ...remoteSet, name: 'Newer' }] },
      { sets: [{ ...remoteSet, name: 'Revoked' }] },
    ];
    let setCall = 0;
    const remote = {
      sampleSets: {
        list: vi.fn(async () => {
          const call = setCall++;
          await new Promise<void>((resolve) => { releases[call] = resolve; });
          return responses[call];
        }),
        create: vi.fn(), update: vi.fn(), remove: vi.fn(),
      },
      samples: {
        list: vi.fn().mockResolvedValue({ samples: [remoteSample] }),
        create: vi.fn(), update: vi.fn(), remove: vi.fn(),
      },
    };
    let ready = true;
    const repository = createSampleRepository({ remote, isReady: () => ready });
    useSampleStore.getState().switchAccount('acct-a');

    const older = repository[operation]('acct-a');
    const newer = repository[operation]('acct-a');
    releases[1]();
    expect(await newer).toEqual({ status: operation === 'hydrate' ? 'hydrated' : 'synced' });
    releases[0]();
    expect(await older).toEqual({ status: 'stale' });
    expect(useSampleStore.getState().getSampleSet('server-set')?.name).toBe('Newer');

    const tokenRevoked = repository[operation]('acct-a');
    ready = false;
    releases[2]();
    expect(await tokenRevoked).toEqual({ status: 'stale' });
  });

  it('reconciles repeatedly without duplicates and preserves unsynced local work', async () => {
    const local = { ...createEmptySample('server-set'), id: 'server-sample', name: 'Local edit', synced: false };
    const localOnly = { ...createEmptySample('local-set'), id: 'local-only', name: 'Offline', synced: false };
    useSampleStore.getState().switchAccount('acct-a');
    useSampleStore.getState().addSampleSet({ ...createEmptySampleSet(), id: 'local-set', sampleIds: ['local-only'] });
    useSampleStore.getState().addSample(localOnly);
    useSampleStore.getState().addSample(local);
    const remote = {
      sampleSets: { list: vi.fn().mockResolvedValue({ sets: [remoteSet] }), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: { list: vi.fn().mockResolvedValue({ samples: [remoteSample] }), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
    };
    const repository = createSampleRepository({ remote, isReady: () => true });

    expect(await repository.hydrate('acct-a')).toEqual({ status: 'hydrated' });
    expect(await repository.hydrate('acct-a')).toEqual({ status: 'hydrated' });
    expect(useSampleStore.getState().samples.map((sample) => sample.id).sort()).toEqual(['local-only', 'server-sample']);
    expect(useSampleStore.getState().getSample('server-sample')?.name).toBe('Local edit');
    expect(remote.sampleSets.create).not.toHaveBeenCalled();
    expect(remote.samples.create).not.toHaveBeenCalled();
    expect(remote.samples.update).not.toHaveBeenCalled();
    expect(useSampleStore.getState().sampleSets.map((set) => set.id).sort()).toEqual(['local-set', 'server-set']);
  });

  it.each(['sync', 'boot'] as const)('%s persists store mutations in dependency order and prevents delete resurrection', async (operation) => {
    const calls: string[] = [];
    const sets = new Map<string, typeof remoteSet>();
    const samples = new Map<string, typeof remoteSample>();
    const remote = {
      sampleSets: {
        list: vi.fn(async () => ({ sets: [...sets.values()] })),
        create: vi.fn(async (write: any) => {
          calls.push(`create-set:${write.id}`);
          const row = { ...remoteSet, ...write, id: write.id, account_id: 'acct-a' };
          sets.set(row.id, row); return row;
        }),
        update: vi.fn(async (id: string, write: any) => {
          calls.push(`update-set:${id}`);
          const row = { ...sets.get(id)!, ...write, updated_at: '2026-03-03' };
          sets.set(id, row); return row;
        }),
        remove: vi.fn(async (id: string) => { calls.push(`remove-set:${id}`); sets.delete(id); return { success: true as const }; }),
      },
      samples: {
        list: vi.fn(async () => ({ samples: [...samples.values()] })),
        create: vi.fn(async (write: any) => {
          calls.push(`create-sample:${write.id}`);
          const row = { ...remoteSample, ...write, id: write.id, account_id: 'acct-a' };
          samples.set(row.id, row); return row;
        }),
        update: vi.fn(async (id: string, write: any) => {
          calls.push(`update-sample:${id}`);
          const row = { ...samples.get(id)!, ...write, updated_at: '2026-03-03' };
          samples.set(id, row); return row;
        }),
        remove: vi.fn(async (id: string) => { calls.push(`remove-sample:${id}`); samples.delete(id); return { success: true as const }; }),
      },
    };
    const repository = createSampleRepository({ remote, isReady: () => true });
    useSampleStore.getState().switchAccount('acct-a');
    useSampleStore.getState().addSampleSet({ ...createEmptySampleSet(), id: 'local-set', name: 'Local set' });
    useSampleStore.getState().addSample({ ...createEmptySample('local-set'), id: 'local-sample', name: 'Local sample' });

    expect(await repository[operation]('acct-a')).toEqual({ status: 'synced' });
    expect(remote.sampleSets.list).toHaveBeenCalledTimes(operation === 'boot' ? 3 : 2);
    expect(remote.samples.list).toHaveBeenCalledTimes(operation === 'boot' ? 3 : 2);
    expect(calls.slice(0, 2)).toEqual(['create-set:local-set', 'create-sample:local-sample']);
    expect(useSampleStore.getState().getSampleSet('local-set')).toMatchObject({ accountId: 'acct-a', synced: true });
    expect(useSampleStore.getState().getSample('local-sample')).toMatchObject({ accountId: 'acct-a', synced: true });

    useSampleStore.getState().archiveSampleSet('local-set');
    expect(await repository[operation]('acct-a')).toEqual({ status: 'synced' });
    expect(sets.get('local-set')?.archived).toBe(true);
    expect(useSampleStore.getState().getSampleSet('local-set')?.archived).toBe(true);

    useSampleStore.getState().updateSampleSet('local-set', { name: 'Edited set' });
    useSampleStore.getState().updateSample('local-sample', { grams: 12 });
    expect(await repository[operation]('acct-a')).toEqual({ status: 'synced' });
    expect(calls).toContain('update-set:local-set');
    expect(calls).toContain('update-sample:local-sample');

    useSampleStore.getState().removeSample('local-sample');
    expect(useSampleStore.getState().sampleTombstones).toContain('local-sample');
    expect(await repository.hydrate('acct-a')).toEqual({ status: 'hydrated' });
    expect(useSampleStore.getState().getSample('local-sample')).toBeUndefined();
    expect(await repository[operation]('acct-a')).toEqual({ status: 'synced' });
    expect(calls).toContain('remove-sample:local-sample');
    expect(useSampleStore.getState().sampleTombstones).toEqual([]);
    expect(await repository.hydrate('acct-a')).toEqual({ status: 'hydrated' });
    expect(useSampleStore.getState().getSample('local-sample')).toBeUndefined();

    useSampleStore.getState().removeSampleSet('local-set');
    expect(useSampleStore.getState().sampleSetTombstones).toContain('local-set');
    expect(await repository.hydrate('acct-a')).toEqual({ status: 'hydrated' });
    expect(useSampleStore.getState().getSampleSet('local-set')).toBeUndefined();
    expect(await repository[operation]('acct-a')).toEqual({ status: 'synced' });
    expect(calls).toContain('remove-set:local-set');
    expect(useSampleStore.getState().sampleSetTombstones).toEqual([]);
  });

  it.each(['sync', 'boot'] as const)('%s retains offline work for retry and never acknowledges the wrong account', async (operation) => {
    let fail = true;
    let release!: () => void;
    let gated = false;
    const remote = {
      sampleSets: {
        list: vi.fn(async () => ({ sets: [] })),
        create: vi.fn(async (write: any) => {
          if (fail) { fail = false; throw new Error('offline'); }
          if (gated) await new Promise<void>((resolve) => { release = resolve; });
          return { ...remoteSet, ...write, id: write.id, account_id: 'acct-a' };
        }),
        update: vi.fn(), remove: vi.fn(),
      },
      samples: { list: vi.fn(async () => ({ samples: [] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
    };
    const repository = createSampleRepository({ remote, isReady: () => true });
    useSampleStore.getState().switchAccount('acct-a');
    useSampleStore.getState().addSampleSet({ ...createEmptySampleSet(), id: 'retry-set' });

    await expect(repository[operation]('acct-a')).rejects.toThrow('offline');
    expect(useSampleStore.getState().getSampleSet('retry-set')?.synced).toBe(false);
    expect(await repository[operation]('acct-a')).toEqual({ status: 'synced' });

    useSampleStore.getState().addSampleSet({ ...createEmptySampleSet(), id: 'switch-set' });
    gated = true;
    const pending = repository[operation]('acct-a');
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    useSampleStore.getState().switchAccount('acct-b');
    release();
    expect(await pending).toEqual({ status: 'stale' });
    expect(useSampleStore.getState().sampleSets).toEqual([]);
    useSampleStore.getState().switchAccount('acct-a');
    expect(useSampleStore.getState().getSampleSet('switch-set')?.synced).toBe(false);
  });

  it.each(['sync', 'boot'] as const)('%s uploads tasting outbox records idempotently and preserves them through rehydrate', async (operation) => {
    const serverSample: any = { ...remoteSample, tastings: [] };
    let tastingCalls = 0;
    let simulateLostResponse = true;
    const remote = {
      sampleSets: { list: vi.fn(async () => ({ sets: [remoteSet] })), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      samples: {
        list: vi.fn(async () => ({ samples: [serverSample] })), create: vi.fn(),
        update: vi.fn(async (_id: string, write: any) => Object.assign(serverSample, write)), remove: vi.fn(),
        addTasting: vi.fn(async (_id: string, write: any) => {
          tastingCalls += 1;
          const row = {
            id: write.id, sample_id: 'server-sample', taster_id: 'admin', tasting: write.tasting,
            rating: write.rating, verdict: write.verdict, would_buy: write.wouldBuy ? 1 : 0,
            personal_note: write.personalNote, created_at: '2026-03-04',
          };
          serverSample.tastings.push(row);
          if (simulateLostResponse) { simulateLostResponse = false; throw new Error('response lost'); }
          return row;
        }),
      },
    };
    const repository = createSampleRepository({ remote, isReady: () => true });
    useSampleStore.getState().switchAccount('acct-a');
    expect(await repository.hydrate('acct-a')).toEqual({ status: 'hydrated' });
    useSampleStore.getState().addTasting('server-sample', {
      id: 'tasting-local', tasterId: 'admin', tasting: { flavor: ['orchid'] }, rating: 9,
      verdict: 'love', wouldBuy: true, personalNote: 'Long finish', createdAt: '2026-03-04',
    });

    await expect(repository[operation]('acct-a')).rejects.toThrow('response lost');
    expect(await repository[operation]('acct-a')).toEqual({ status: 'synced' });
    expect(tastingCalls).toBe(1);
    expect(await repository.hydrate('acct-a')).toEqual({ status: 'hydrated' });
    expect(useSampleStore.getState().getSample('server-sample')?.tastings).toEqual([
      expect.objectContaining({ id: 'tasting-local', verdict: 'love', wouldBuy: true, personalNote: 'Long finish' }),
    ]);
  });
});
