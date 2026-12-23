import { beforeEach, describe, expect, it, vi } from 'vitest';

const { syncMock, saveMock, listMock, samplesListMock, tokenAccount, tokenUser } = vi.hoisted(() => ({
  syncMock: vi.fn(),
  saveMock: vi.fn(),
  listMock: vi.fn(),
  samplesListMock: vi.fn(),
  tokenAccount: { current: 'acct-a' as string | null },
  tokenUser: { current: 'user-a' as string | null },
}));

vi.mock('./api', () => ({
  hasToken: () => true,
  isTokenScopedToAccount: (accountId: string, userId?: string | null) => tokenAccount.current === accountId && (userId === undefined || tokenUser.current === userId),
  api: {
    compass: {
      sync: syncMock,
      saveEncounter: saveMock,
      remove: vi.fn(),
      promote: vi.fn(),
      list: listMock,
    },
    samples: { list: samplesListMock },
  },
}));

// Exercise the real worker codec without adding Worker sources to the frontend
// TypeScript project (the Worker has its own typecheck).
const workerCodecPath = '../../worker/src/compassCodec.ts';
const { COMPASS_COLUMNS, decodeCompassWrite } = await import(workerCodecPath);
import { useSampleStore } from '../samples/sampleStore';
import { createSampleRepository } from '../samples/sampleRepository';
import { createEmptySample, createEmptySampleSet } from '../samples/types';
import { createEmptyEntry } from '../components/TeaCompass/types';
import { useTeaCompassStore } from './teaCompassStore';
import { compassPersonKey } from './teaCompassStore';
import { useAppStore } from './store';
import { useNotesStore, notesPersonKey } from './notesStore';
import { hydrateCompassEntries, syncCompassEntries, ensureCompassEncounterSaved } from './teaCompassSync';

function entry(id: string) {
  return { ...createEmptyEntry(), id, name: id, synced: false };
}

describe('Compass sync acknowledgements', () => {
  beforeEach(() => {
    useAppStore.setState({ activeUserId: 'user-a', activeAccountId: 'acct-a' });
    useSampleStore.setState({ samples: [], sampleSets: [], accountScopeId: null, dataByAccount: {} });
    syncMock.mockReset();
    saveMock.mockReset();
    useNotesStore.setState({ notes: [], sessions: [], personScopeKey: notesPersonKey('acct-a', 'user-a'), scopeRevision: 0 });
    listMock.mockReset();
    listMock.mockResolvedValue({ entries: [] });
    samplesListMock.mockReset();
    samplesListMock.mockResolvedValue({ samples: [] });
    tokenAccount.current = 'acct-a';
    tokenUser.current = 'user-a';
    useTeaCompassStore.setState({
      entries: [],
      entriesByAccount: {},
      accountScopeId: 'acct-a',
      userScopeId: 'user-a',
      deletedIds: [],
      pendingPromotions: [],
      syncError: false,
    });
  });

  function queuedBatch() {
    const set = { ...createEmptySampleSet(), id: 'batch', name: 'January', sampleIds: ['draft'] };
    const tea = { ...entry('tea'), sampleState: 'received' as const, sampleSetId: set.id };
    const portion = { ...createEmptySample(set.id), id: 'draft', name: tea.name, compassEntryId: tea.id, grams: 8.25 };
    useSampleStore.setState({ accountScopeId: 'acct-a', sampleSets: [set], samples: [portion],
      sampleTombstones: [], sampleSetTombstones: [], dataByAccount: {} });
    useTeaCompassStore.setState({ entries: [tea, entry('other')] });

    const stamp = { account_id: 'acct-a', created_at: set.createdAt, updated_at: set.updatedAt };
    const batch = { ...stamp, id: set.id, name: set.name, purpose: set.purpose };
    const sample = { ...stamp, id: 'canonical', set_id: set.id, compass_entry_id: tea.id,
      name: tea.name, grams: portion.grams, status: 'received', created_by: 'admin' };
    const remote = {
      sampleSets: {
        list: vi.fn().mockResolvedValueOnce({ sets: [] }).mockResolvedValue({ sets: [batch] }),
        create: vi.fn().mockResolvedValue(batch), update: vi.fn(), remove: vi.fn(),
      },
      samples: {
        list: vi.fn().mockResolvedValueOnce({ samples: [] }).mockResolvedValueOnce({ samples: [] }).mockResolvedValue({ samples: [sample] }),
        create: vi.fn().mockResolvedValue(sample), update: vi.fn(), remove: vi.fn(),
      },
    };
    return { remote, batch, repository: createSampleRepository({ remote, isReady: () => true }) };
  }

  it('does not strand an edited Library tea behind an existing batch rename', async () => {
    queuedBatch();
    // Only the batch and Library tea have changed. No pending portion will
    // ask the Samples writer to send the tea after the rename.
    useSampleStore.setState(state => ({
      samples: state.samples.map(sample => ({ ...sample, synced: true, accountId: 'acct-a' })),
      sampleSets: state.sampleSets.map(batch => ({ ...batch, accountId: 'acct-a', synced: false })),
    }));
    syncMock.mockResolvedValueOnce({ syncedIds: ['tea', 'other'] });
    listMock.mockResolvedValueOnce({ entries: [{ id: 'other', name: 'Other' }, { id: 'tea', name: 'Tea', sample_set_id: 'batch' }] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[0][0].map(({ id }: { id: string }) => id)).toEqual(['tea', 'other']);
    expect(useTeaCompassStore.getState().entries.find(e => e.id === 'tea')?.synced).toBe(true);
  });

  it('saves unrelated teas while a new batch is pending, then retries a failed tea before writing its portion', async () => {
    const { remote, repository } = queuedBatch();
    syncMock.mockResolvedValueOnce({ syncedIds: ['other'] })
      .mockResolvedValueOnce({ syncedIds: [] })
      .mockResolvedValueOnce({ syncedIds: ['tea'] });
    listMock.mockResolvedValueOnce({ entries: [{ id: 'other', name: 'Other' }] })
      .mockResolvedValue({ entries: [{ id: 'other', name: 'Other' }, { id: 'tea', name: 'Tea', sample_set_id: 'batch' }] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[0][0].map(({ id }: { id: string }) => id)).toEqual(['other']);

    await expect(repository.sync('acct-a')).rejects.toThrow(/waiting to save/);
    expect(remote.sampleSets.create.mock.invocationCallOrder[0]).toBeLessThan(syncMock.mock.invocationCallOrder[1]);
    expect(syncMock.mock.calls[1][0]).toEqual([expect.objectContaining({ id: 'tea', sample_set_id: 'batch' })]);
    expect(remote.samples.create).not.toHaveBeenCalled();
    expect(useSampleStore.getState().getSample('draft')).toMatchObject({ synced: false, grams: 8.25 });
    expect(useTeaCompassStore.getState().entries.find(e => e.id === 'tea')?.synced).toBe(false);

    await expect(repository.sync('acct-a')).resolves.toEqual({ status: 'synced' });
    expect(remote.sampleSets.create).toHaveBeenCalledTimes(1);
    expect(remote.sampleSets.update).not.toHaveBeenCalled();
    expect(remote.samples.create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ compass_entry_id: 'tea', set_id: 'batch', grams: 8.25 }), { background: true },
    );
    expect(useSampleStore.getState().samples).toEqual([expect.objectContaining({ id: 'canonical', synced: true, grams: 8.25 })]);
  });

  it('saves a first supplier picked while the empty batch is saving before its new tea', async () => {
    const { remote, batch, repository } = queuedBatch();
    useSampleStore.setState(state => ({
      sampleSets: state.sampleSets.map(set => ({ ...set, updatedAt: '2026-01-01', sampleIds: [] })),
      samples: [],
    }));
    const portion = { ...createEmptySample(batch.id), id: 'draft', compassEntryId: 'tea', sourceId: 'vendor' };
    remote.sampleSets.create.mockImplementationOnce(async () => {
      useSampleStore.getState().updateSampleSet(batch.id, { sourceId: 'vendor', sourceName: 'Chen', sampleIds: ['draft'] });
      useSampleStore.getState().addSample(portion);
      useTeaCompassStore.getState().updateEntry('tea', { vendorId: 'vendor', vendorName: 'Chen' });
      return batch;
    });
    await repository.sync('acct-a');
    expect(syncMock).not.toHaveBeenCalled();
    expect(useSampleStore.getState().getSampleSet(batch.id)).toMatchObject({ sourceId: 'vendor', synced: false });
    remote.sampleSets.update.mockResolvedValue({ ...batch, source_id: 'vendor', source_name: 'Chen' });
    syncMock.mockResolvedValueOnce({ syncedIds: ['tea', 'other'] });
    await repository.sync('acct-a');
    const batchRequest = { background: true, expectedAuth: { accountId: 'acct-a', userId: 'user-a' } };
    expect(remote.sampleSets.create).toHaveBeenLastCalledWith(expect.objectContaining({ id: batch.id }), batchRequest);
    expect(remote.sampleSets.update).toHaveBeenCalledExactlyOnceWith(batch.id,
      { source_id: 'vendor', source_name: 'Chen' }, batchRequest);
    expect(remote.sampleSets.update.mock.invocationCallOrder[0]).toBeLessThan(syncMock.mock.invocationCallOrder[0]);
    expect(syncMock.mock.calls[0][0]).toContainEqual(expect.objectContaining({ id: 'tea', vendor_id: 'vendor' }));
    expect(remote.samples.create).toHaveBeenCalledOnce();
  });

  it('does not send a second person’s Library queue if sign-in changes while saving a batch', async () => {
    const { remote, batch, repository } = queuedBatch();
    remote.sampleSets.create.mockImplementationOnce(async () => {
      tokenUser.current = 'user-b';
      useTeaCompassStore.getState().switchAccount('acct-a', 'user-b');
      useTeaCompassStore.getState().addEntry(entry('second'));
      return batch;
    });
    await expect(repository.sync('acct-a')).resolves.toEqual({ status: 'stale' });
    expect(syncMock).not.toHaveBeenCalled();
    expect(remote.samples.create).not.toHaveBeenCalled();
  });

  it('keeps A drafts and offline saves private when B signs into the same shop, then restores A', async () => {
    const store = useTeaCompassStore.getState();
    store.switchAccount('acct-a', 'user-a');
    const draftId = store.startNewCapture();
    store.updateEntry(draftId, { name: 'A unfinished' });
    store.addEntry(entry('a-offline'));

    store.switchAccount(null, null);
    expect(useTeaCompassStore.getState().entries).toEqual([]);
    tokenUser.current = 'user-b';
    store.switchAccount('acct-a', 'user-b');
    expect(useTeaCompassStore.getState().pendingEntries).toEqual([]);
    expect(useTeaCompassStore.getState().entries).toEqual([]);
    listMock.mockResolvedValue({ entries: [{ ...entry('shared-saved'), photos: '[]', audio_clips: '[]' }] });
    await hydrateCompassEntries('acct-a');
    expect(useTeaCompassStore.getState().entries.map(e => e.id)).toEqual(['shared-saved']);
    await syncCompassEntries('acct-a');
    expect(syncMock).not.toHaveBeenCalled();
    useTeaCompassStore.getState().updateEntry('shared-saved', { name: 'B authorized edit' });
    syncMock.mockResolvedValue({ syncedIds: ['shared-saved'] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[0][0][0].id).toBe('shared-saved');

    store.switchAccount(null, null);
    tokenUser.current = 'user-a';
    store.switchAccount('acct-a', 'user-a');
    expect(useTeaCompassStore.getState().pendingEntries.map(e => e.id)).toEqual([draftId]);
    expect(useTeaCompassStore.getState().entries.map(e => e.id)).toContain('a-offline');
  });

  it('refuses A queued sync after token changes to B before the facade effect', async () => {
    useTeaCompassStore.setState({ entries: [entry('a-offline')] });
    tokenUser.current = 'user-b';
    await syncCompassEntries('acct-a');
    expect(syncMock).not.toHaveBeenCalled();
  });

  it('normalizes nullable server names before entries reach the Compass store', async () => {
    listMock.mockResolvedValue({
      entries: [{
        ...entry('nameless'),
        name: null,
        synced: undefined,
        photos: '[]',
        audio_clips: '[]',
      }],
    });

    await hydrateCompassEntries('acct-a');

    expect(useTeaCompassStore.getState().entries[0]?.name).toBe('');
  });

  it('drops a synced tea the server no longer lists (deleted elsewhere) and keeps one with unsent changes', async () => {
    useTeaCompassStore.setState({ entries: [
      { ...entry('deleted-elsewhere'), synced: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
      { ...entry('still-here'), synced: true },
      { ...entry('saved-just-now'), synced: true },
      { ...entry('unsent-here'), synced: false },
    ] });
    listMock.mockResolvedValue({ entries: [{ ...entry('still-here'), photos: '[]', audio_clips: '[]' }] });
    await hydrateCompassEntries('acct-a');
    const ids = useTeaCompassStore.getState().entries.map((e) => e.id).sort();
    // Saved a moment ago and not yet in the list it raced: kept, not blinked out.
    expect(ids).toEqual(['saved-just-now', 'still-here', 'unsent-here']);
  });

  it('roundtrips a broad family through strict server JSON without inventing a sense', async () => {
    const tasting = { flavorFamilies: ['floral'], basicTastes: ['Umami' as const], huiGanIntensity: 0, huiGan: false };
    useTeaCompassStore.setState({ entries: [{ ...entry('broad'), tasting }] });
    syncMock.mockImplementation(async (entries) => {
      const decoded = decodeCompassWrite(entries[0], true);
      expect(decoded).toHaveProperty('values');
      if (!('values' in decoded)) throw new Error('Tasting rejected by server codec');
      listMock.mockResolvedValue({ entries: [{ id: 'broad', name: 'broad', ...decoded.values }] });
      return { syncedIds: ['broad'] };
    });
    await syncCompassEntries('acct-a');
    await hydrateCompassEntries('acct-a');
    expect(useTeaCompassStore.getState().entries[0].tasting).toEqual(tasting);
  });

  it('roundtrips private shop and transport fields through the server codec', async () => {
    listMock.mockResolvedValue({ entries: [{ ...entry('sourcing'), shop_name: '惜物堂', transport_mode: 'air', photos: '[]', audio_clips: '[]' }] });
    await hydrateCompassEntries('acct-a');
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ shopName: '惜物堂', transportMode: 'air', synced: true });
    useTeaCompassStore.getState().updateEntry('sourcing', { notes: 'changed' });
    syncMock.mockResolvedValue({ success: true });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[0][0][0]).toMatchObject({ shop_name: '惜物堂', transport_mode: 'air' });
  });

  it('roundtrips structured sourcing fields, route arrays, zero and explicit clears', async () => {
    const route = { id: 'air-quote', mode: 'air' as const, amount: 0, currency: 'HKD', basis: 'kg' as const, basis_quantity: 1, price_kind: 'landed' as const };
    useTeaCompassStore.setState({ entries: [{ ...entry('structured'), ageQuoted: 'About 20 years', grade: 'Special', packSizeGrams: 357,
      packSizeLabel: 'Cake', vendorItemNumber: 'PE1', discountPercent: 0, quoteId: 'vendor-quote', shopName: 'Shop name', transportMode: 'air', routeQuotes: [route] }] });
    syncMock.mockResolvedValue({ syncedIds: ['structured'] });
    listMock.mockImplementation(async () => ({ entries: syncMock.mock.calls.at(-1)![0] }));
    expect(await syncCompassEntries('acct-a')).toBe(1);
    const payload = syncMock.mock.calls[0][0][0];
    expect(payload).toMatchObject({ age_quoted: 'About 20 years', grade: 'Special', pack_size_grams: 357, pack_size_label: 'Cake', vendor_item_number: 'PE1', discount_percent: 0, quote_id: 'vendor-quote' });
    expect(payload.route_quotes).toEqual([route]);
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ routeQuotes: [route], discountPercent: 0, quoteId: 'vendor-quote' });
    useTeaCompassStore.getState().updateEntry('structured', { ageQuoted: null, grade: null, packSizeGrams: null, packSizeLabel: null, vendorItemNumber: null, discountPercent: null, quoteId: null, shopName: null, transportMode: null, routeQuotes: [] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls.at(-1)![0][0]).toMatchObject({ age_quoted: null, grade: null, pack_size_grams: null, pack_size_label: null, vendor_item_number: null, discount_percent: null, quote_id: null, shop_name: null, transport_mode: null, route_quotes: [] });
    expect(decodeCompassWrite(syncMock.mock.calls.at(-1)![0][0], true)).toHaveProperty('values');
  });

  it('syncs an edited hydrated row through strict worker validation while retaining read metadata and local fields', async () => {
    const route = { id: 'zero-route', mode: 'air', amount: 0, currency: 'HKD', basis: 'kg', basis_quantity: 1, price_kind: 'landed' };
    const hydrated = { id: 'PE1', name: 'Original', account_id: 'acct-a', import_item_id: 'receipt-line',
      archived_at: null, deleted_at: null, merged_into_id: null, stock_grams: 0,
      origin_country: 'China', vendor_item_number: 'LKY-PE1', price_amount: 0,
      grade: null, discount_percent: 0, route_quotes: JSON.stringify([route]),
      photos: '[]', audio_clips: '[]', created_at: '2026-10-08T00:00:00Z', updated_at: '2026-10-08T00:00:00Z' };
    listMock.mockResolvedValue({ entries: [hydrated] });
    await hydrateCompassEntries('acct-a');
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ import_item_id: 'receipt-line', stock_grams: 0, originCountry: 'China' });
    useTeaCompassStore.getState().updateEntry('PE1', { name: 'Edited', sampleGrams: 0, sampleVerdict: 'like', sampleWouldBuy: false,
      tasteOrder: 1, tastingHistory: [], vendorDetails: { phone: 'local' } });
    syncMock.mockImplementation(async (entries) => {
      for (const payload of entries) expect(decodeCompassWrite(payload, true)).toHaveProperty('values');
      return { syncedIds: entries.map((item: any) => item.id) };
    });
    expect(await syncCompassEntries('acct-a')).toBe(1);
    const payload = syncMock.mock.calls[0][0][0];
    expect(payload).toMatchObject({ id: 'PE1', name: 'Edited', origin_country: 'China', vendor_item_number: 'LKY-PE1',
      price_amount: 0, grade: null, discount_percent: 0, route_quotes: [route] });
    for (const key of ['account_id','import_item_id','archived_at','deleted_at','merged_into_id','stock_grams','sampleGrams',
      'sampleVerdict','sampleWouldBuy','tasteOrder','tastingHistory','vendorDetails','synced']) expect(payload).not.toHaveProperty(key);
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ synced: true, import_item_id: 'receipt-line', sampleGrams: 0, sampleWouldBuy: false });
  });

  it('clears a nullable local route value as the strict API empty array without changing nullable scalars', async () => {
    useTeaCompassStore.setState({ entries: [{ ...entry('clear-routes'), routeQuotes: null, grade: null, discountPercent: 0 } as any] });
    syncMock.mockImplementation(async (entries) => {
      expect(decodeCompassWrite(entries[0], true)).toHaveProperty('values');
      return { syncedIds: ['clear-routes'] };
    });
    expect(await syncCompassEntries('acct-a')).toBe(1);
    expect(syncMock.mock.calls[0][0][0]).toMatchObject({ route_quotes: [], grade: null, discount_percent: 0 });
  });

  it('still writes origin_country on older local rows carrying the snake-case field', async () => {
    const oldLocal = Object.assign(entry('legacy-origin'), { origin_country: 'China' });
    useTeaCompassStore.setState({ entries: [oldLocal] });
    syncMock.mockResolvedValue({ syncedIds: ['legacy-origin'] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[0][0][0]).toMatchObject({ origin_country: 'China' });
    expect(syncMock.mock.calls[0][0][0]).not.toHaveProperty('originCountry');
  });

  it('keeps every accepted editable column while excluding unknown hydrated extensions', async () => {
    const record = Object.fromEntries(COMPASS_COLUMNS.map(column => [column, null]));
    Object.assign(record, { id: 'all-columns', name: 'All editable columns', photos: '[]', audio_clips: '[]', route_quotes: '[]', tasting: '{}',
      unexpected_future_metadata: 'read only', import_item_id: 'import' });
    listMock.mockResolvedValue({ entries: [record] });
    await hydrateCompassEntries('acct-a');
    useTeaCompassStore.getState().updateEntry('all-columns', { name: 'Edited all columns', givenName: 'Chosen title' });
    syncMock.mockResolvedValue({ syncedIds: ['all-columns'] });
    await syncCompassEntries('acct-a');
    const payload = syncMock.mock.calls[0][0][0];
    expect(Object.keys(payload).sort()).toEqual(['id', ...COMPASS_COLUMNS].sort());
    expect(decodeCompassWrite(payload, true)).toHaveProperty('values');
  });

  it('does not resend an unchanged name with unrelated edits, preserving newer inventory renames', async () => {
    listMock.mockResolvedValue({ entries: [{ id: 'named', name: 'Source', given_name: 'Old name', photos: '[]', audio_clips: '[]' }] });
    await hydrateCompassEntries('acct-a');
    useTeaCompassStore.getState().updateEntry('named', { notes: 'New note' });
    syncMock.mockResolvedValue({ syncedIds: ['named'] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[0][0][0]).not.toHaveProperty('given_name');
    useTeaCompassStore.getState().updateEntry('named', { givenName: 'Chosen new name' });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[1][0][0]).toHaveProperty('given_name', 'Chosen new name');
  });

  it('hydrates route quotes already decoded as arrays without discarding evidence', async () => {
    const route = { id: 'sea-quote', mode: 'sea', amount: 20, currency: 'HKD', basis: 'total', basis_quantity: 1, price_kind: 'tea_only' };
    listMock.mockResolvedValue({ entries: [{ ...entry('array-route'), route_quotes: [route], photos: [], audio_clips: [] }] });
    await hydrateCompassEntries('acct-a');
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ routeQuotes: [route], synced: true });
  });

  it('never downgrades a durable Compass lifecycle from lagging sample logistics', async () => {
    listMock.mockResolvedValue({ entries: [{
      ...entry('already-tasted'), synced: undefined, photos: '[]', audio_clips: '[]',
      sample_state: 'tasted', sample_set_id: 'batch-1',
    }] });
    samplesListMock.mockResolvedValue({ samples: [{
      id: 'portion-1', account_id: 'acct-a', compass_entry_id: 'already-tasted', set_id: 'batch-1',
      status: 'requested', tastings: [],
    }] });
    await hydrateCompassEntries('acct-a');
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ sampleState: 'tasted', sampleSetId: 'batch-1', synced: true });
  });

  it('keeps an entry unsynced when it was edited while its save was in the air', async () => {
    useTeaCompassStore.setState({ entries: [{ ...entry('typing'), updatedAt: '2026-10-07T01:00:00.000Z' }] });
    syncMock.mockImplementation(async () => {
      // The note typed during the request, before the server answers.
      useTeaCompassStore.setState((state) => ({
        entries: state.entries.map((e) => (e.id === 'typing' ? { ...e, notes: 'typed mid-save', updatedAt: '2026-10-07T01:00:01.000Z' } : e)),
      }));
      return { synced: 1, syncedIds: ['typing'] };
    });

    await syncCompassEntries('acct-a');
    const after = useTeaCompassStore.getState().entries.find((e) => e.id === 'typing')!;
    expect(after.synced).toBe(false);
    expect(after.notes).toBe('typed mid-save');
  });

  it('rehydrates canonical sample links and lifecycle after an acknowledged save', async () => {
    useTeaCompassStore.setState({ entries: [{ ...entry('sampled'), sampleState: 'requested' }] });
    syncMock.mockResolvedValue({ syncedIds: ['sampled'] });
    listMock.mockResolvedValue({ entries: [{ ...entry('sampled'), sample_state: 'received', sample_set_id: 'canonical-vendor-set', photos: '[]', audio_clips: '[]' }] });
    expect(await syncCompassEntries('acct-a')).toBe(1);
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ sampleState: 'received', sampleSetId: 'canonical-vendor-set', synced: true });
  });

  it('keeps newer local edits dirty when canonical hydration is in flight', async () => {
    useTeaCompassStore.setState({ entries: [entry('editing')] });
    syncMock.mockResolvedValue({ syncedIds: ['editing'] });
    listMock.mockImplementation(async () => {
      useTeaCompassStore.getState().updateEntry('editing', { notes: 'New note during refresh' });
      return { entries: [{ ...entry('editing'), notes: 'Saved note', photos: '[]', audio_clips: '[]' }] };
    });
    expect(await syncCompassEntries('acct-a')).toBe(1);
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ notes: 'New note during refresh', synced: false });
  });

  it('retains acknowledgement when the canonical refresh fails', async () => {
    useTeaCompassStore.setState({ entries: [entry('saved')] });
    syncMock.mockResolvedValue({ syncedIds: ['saved'] });
    listMock.mockRejectedValue(new Error('Read unavailable'));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await syncCompassEntries('acct-a')).toBe(1);
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ id: 'saved', synced: true });
    expect(useTeaCompassStore.getState().syncError).toBe(false);
    warning.mockRestore();
  });

  it('ignores a canonical read after leaving and returning to the same account', async () => {
    useTeaCompassStore.setState({ entries: [entry('saved')] });
    syncMock.mockResolvedValue({ syncedIds: ['saved'] });
    listMock.mockImplementation(async () => {
      useTeaCompassStore.getState().switchAccount('acct-b');
      useTeaCompassStore.getState().switchAccount('acct-a');
      return { entries: [{ ...entry('foreign-generation'), photos: '[]', audio_clips: '[]' }] };
    });
    expect(await syncCompassEntries('acct-a')).toBe(1);
    expect(useTeaCompassStore.getState().entries.map(row => row.id)).toEqual(['saved']);
  });

  it('runs one sync at a time', async () => {
    let release!: () => void;
    syncMock.mockImplementation(() => new Promise((resolve) => { release = () => resolve({ synced: 1, syncedIds: ['one'] }); }));
    useTeaCompassStore.setState({ entries: [entry('one')] });
    const first = syncCompassEntries('acct-a');
    const second = syncCompassEntries('acct-a');
    await new Promise((r) => setTimeout(r, 0));
    release();
    await Promise.all([first, second]);
    expect(syncMock).toHaveBeenCalledTimes(1);
  });

  it('marks only acknowledged ids synced and keeps collisions queued', async () => {
    syncMock.mockResolvedValue({
      synced: 1,
      syncedIds: ['accepted'],
      conflicts: ['collision'],
    });
    useTeaCompassStore.setState({ entries: [entry('accepted'), entry('collision')] });

    expect(await syncCompassEntries('acct-a')).toBe(1);
    // Read by id, not position: sync sorts newest first by createdAt, which
    // createEmptyEntry stamps with the current time, so two entries made in
    // different milliseconds swap places. Comparing the list in order failed
    // whenever they did (main's check, 2026-10-10; every run in isolation).
    expect(Object.fromEntries(useTeaCompassStore.getState().entries.map(({ id, synced }) => [id, synced]))).toEqual({
      accepted: true,
      collision: false,
    });
    expect(useTeaCompassStore.getState().syncError).toBe(true);
  });

  it('marks automatic hydration and sync requests as background work', async () => {
    listMock.mockResolvedValue({ entries: [] });

    await hydrateCompassEntries('acct-a');

    expect(listMock).toHaveBeenCalledWith(undefined, { background: true, expectedAuth: { accountId: 'acct-a', userId: 'user-a' } });
    expect(samplesListMock).not.toHaveBeenCalled();

    syncMock.mockResolvedValue({ synced: 1, syncedIds: ['pending'] });
    useTeaCompassStore.setState({ entries: [entry('pending')] });

    await syncCompassEntries('acct-a');

    expect(syncMock).toHaveBeenCalledWith(
      [expect.objectContaining({ id: 'pending' })],
      { background: true, expectedAuth: { accountId: 'acct-a', userId: 'user-a' } },
    );
  });

  it('sends durable sample unlink fields without the client-only isSample mirror', async () => {
    syncMock.mockResolvedValue({ synced: 1, syncedIds: ['unlinked'] });
    useTeaCompassStore.setState({
      entries: [{
        ...entry('unlinked'), sampleSetId: undefined, sampleState: null, isSample: false,
        decision: 'selected', verdict: 'love', status: 'noted',
      }],
    });

    expect(await syncCompassEntries('acct-a')).toBe(1);
    expect(syncMock).toHaveBeenCalledWith(
      [expect.objectContaining({
        id: 'unlinked', sample_set_id: null, sample_state: null,
        decision: 'selected', verdict: 'love', status: 'noted',
      })],
      { background: true, expectedAuth: { accountId: 'acct-a', userId: 'user-a' } },
    );
    expect(syncMock.mock.calls[0][0][0]).not.toHaveProperty('isSample');
  });

  it('does not trust a numeric count without explicit id acknowledgements', async () => {
    syncMock.mockResolvedValue({ synced: 2 });
    useTeaCompassStore.setState({ entries: [entry('one'), entry('two')] });

    expect(await syncCompassEntries('acct-a')).toBe(0);
    expect(useTeaCompassStore.getState().entries.every(item => !item.synced)).toBe(true);
    expect(useTeaCompassStore.getState().syncError).toBe(true);
  });

  it('never sends an unsynced entry from a different account', async () => {
    syncMock.mockResolvedValue({ synced: 1, syncedIds: ['b-only'] });
    useTeaCompassStore.setState({
      accountScopeId: 'acct-a',
      entries: [entry('a-unsynced')],
      entriesByAccount: { [compassPersonKey('acct-b', 'user-a')!]: [entry('b-only')] },
    });

    useTeaCompassStore.getState().switchAccount('acct-b');
    tokenAccount.current = 'acct-b';
    await syncCompassEntries('acct-b');

    const payload = syncMock.mock.calls[0]?.[0] as Array<{ id: string }>;
    expect(payload.map((item) => item.id)).toEqual(['b-only']);
    expect(payload.some((item) => item.id === 'a-unsynced')).toBe(false);
  });

  it('refuses sync and hydration requested for a non-active account', async () => {
    useTeaCompassStore.setState({ accountScopeId: 'acct-a', entries: [entry('a-only')] });

    expect(await syncCompassEntries('acct-b')).toBe(0);
    await hydrateCompassEntries('acct-b');

    expect(syncMock).not.toHaveBeenCalled();
    expect(listMock).not.toHaveBeenCalled();
    expect(useTeaCompassStore.getState().entries.map((item) => item.id)).toEqual(['a-only']);
  });

  it('waits for the refreshed JWT account before starting remote work', async () => {
    useTeaCompassStore.setState({ accountScopeId: 'acct-b', entries: [entry('b-unsynced')] });
    tokenAccount.current = 'acct-a';

    await hydrateCompassEntries('acct-b');
    expect(await syncCompassEntries('acct-b')).toBe(0);
    expect(listMock).not.toHaveBeenCalled();
    expect(syncMock).not.toHaveBeenCalled();

    tokenAccount.current = 'acct-b';
    listMock.mockResolvedValue({ entries: [] });
    syncMock.mockResolvedValue({ synced: 1, syncedIds: ['b-unsynced'] });
    await hydrateCompassEntries('acct-b');
    expect(await syncCompassEntries('acct-b')).toBe(1);
    expect(listMock).toHaveBeenCalledTimes(2);
    expect(syncMock).toHaveBeenCalledTimes(1);
  });

  it('ignores stale sync acknowledgements after switching accounts', async () => {
    let resolveSync!: (value: { synced: number; syncedIds: string[] }) => void;
    syncMock.mockReturnValue(new Promise((resolve) => { resolveSync = resolve; }));
    useTeaCompassStore.setState({ accountScopeId: 'acct-a', entries: [entry('a-pending')] });

    const pending = syncCompassEntries('acct-a');
    useTeaCompassStore.getState().switchAccount('acct-b');
    useTeaCompassStore.getState().switchAccount('acct-a');
    resolveSync({ synced: 1, syncedIds: ['a-pending'] });
    expect(await pending).toBe(0);

    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ id: 'a-pending', synced: false });
  });

  it('ignores a stale hydrate response after the active account changes', async () => {
    let resolveList!: (value: { entries: unknown[] }) => void;
    listMock.mockReturnValue(new Promise((resolve) => { resolveList = resolve; }));
    useTeaCompassStore.setState({ accountScopeId: 'acct-a', entries: [] });

    const pending = hydrateCompassEntries('acct-a');
    useTeaCompassStore.getState().switchAccount('acct-b');
    const b = entry('b-local');
    useTeaCompassStore.getState().addEntry(b);
    resolveList({ entries: [{ ...entry('a-server'), photos: '[]', audio_clips: '[]' }] });
    await pending;

    expect(useTeaCompassStore.getState().accountScopeId).toBe('acct-b');
    expect(useTeaCompassStore.getState().entries.map((item) => item.id)).toEqual(['b-local']);
  });
  it('keeps edits made during a save dirty until their own acknowledgement', async () => {
    let resolve!: (value: unknown) => void;
    syncMock.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    useTeaCompassStore.setState({ entries: [entry('editing')] });
    const pending = syncCompassEntries('acct-a');
    await vi.waitFor(() => expect(syncMock).toHaveBeenCalledTimes(1));
    useTeaCompassStore.getState().updateEntry('editing', { name: 'Newer typing' });
    resolve({ syncedIds: ['editing'] });
    await pending;
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ name: 'Newer typing', synced: false });
    syncMock.mockResolvedValueOnce({ syncedIds: ['editing'] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[1][0][0].name).toBe('Newer typing');
    expect(useTeaCompassStore.getState().entries[0].synced).toBe(true);
  });

  it('round trips country and captured teaware details through server names', async () => {
    syncMock.mockImplementation(async (rows) => {
      listMock.mockResolvedValue({ entries: rows });
      return { syncedIds: rows.map((row: { id: string }) => row.id) };
    });
    useTeaCompassStore.setState({ entries: [{ ...entry('pot'), originCountry: 'China', clayType: 'ZiNi', materialNote: 'Purple clay', sellPrice: 20,
      tastingHistory: [{ data: { flavor: ['floral'] }, date: '2026-10-27' }] } as never] });
    await syncCompassEntries('acct-a');
    expect(syncMock.mock.calls[0][0][0]).toMatchObject({ origin_country: 'China', clay_type: 'ZiNi', material_note: 'Purple clay', sell_price: 20 });
    useTeaCompassStore.setState({ entries: [] });
    await hydrateCompassEntries('acct-a');
    expect(useTeaCompassStore.getState().entries[0]).toMatchObject({ originCountry: 'China', clayType: 'ZiNi', materialNote: 'Purple clay', sellPrice: 20,
      tastingHistory: [{ data: { flavor: ['floral'] }, date: '2026-10-27' }] });
  });

});


describe('explicit Source save acknowledgement',()=>{
 beforeEach(()=>{
  useAppStore.setState({activeUserId:'user-a',activeAccountId:'acct-a'});
  tokenAccount.current='acct-a';tokenUser.current='user-a';saveMock.mockReset();syncMock.mockReset();
  useTeaCompassStore.setState({entries:[{...entry('save-tea'),photos:['https://media.teajia.co/leaf.jpg']}],pendingEntries:[],accountScopeId:'acct-a',userScopeId:'user-a',syncError:false});
  useNotesStore.setState({notes:[{id:'voice',accountId:'acct-a',compassEntryId:'save-tea',text:'Clear test phrase',sourceType:'voice',authorId:'user-a',authorName:'Owner',visibility:'private',createdAt:'2026-11-19',synced:false}],sessions:[],personScopeKey:notesPersonKey('acct-a','user-a'),scopeRevision:0});
 });
 it('uses foreground Save for the exact tea and voice note while background sync is paused',async()=>{
  syncMock.mockRejectedValue(new Error('background_paused'));
  saveMock.mockResolvedValue({syncedIds:['save-tea'],noteIds:['voice'],sessionIds:[]});
  await ensureCompassEncounterSaved('save-tea');
  expect(syncMock).not.toHaveBeenCalled();
  expect(saveMock).toHaveBeenCalledWith('save-tea',expect.objectContaining({entry:expect.objectContaining({id:'save-tea',photos:JSON.stringify(['https://media.teajia.co/leaf.jpg'])}),notes:[expect.objectContaining({id:'voice',compass_entry_id:'save-tea',text:'Clear test phrase'})]}),{expectedAuth:{accountId:'acct-a',userId:'user-a'}});
  expect(useTeaCompassStore.getState().getEntry('save-tea')?.synced).toBe(true);
  expect(useNotesStore.getState().notes[0].synced).toBe(true);
 });
 it('retains the tea and note locally when the server refuses Save',async()=>{
  saveMock.mockRejectedValue(new Error('Save unavailable'));
  await expect(ensureCompassEncounterSaved('save-tea')).rejects.toThrow('Save unavailable');
  expect(useTeaCompassStore.getState().getEntry('save-tea')?.synced).toBe(false);
  expect(useNotesStore.getState().notes[0].synced).toBe(false);
 });
 it('keeps edits typed during Save dirty rather than acknowledging text the server never received',async()=>{
  saveMock.mockImplementation(async()=>{useTeaCompassStore.getState().updateEntry('save-tea',{name:'Newer name'});useNotesStore.setState(s=>({notes:s.notes.map(n=>({...n,text:'Newer words',synced:false}))}));return{syncedIds:['save-tea'],noteIds:['voice'],sessionIds:[]}});
  await expect(ensureCompassEncounterSaved('save-tea')).rejects.toThrow(/latest changes/);
  expect(useTeaCompassStore.getState().getEntry('save-tea')).toMatchObject({name:'Newer name',synced:false});
  expect(useNotesStore.getState().notes[0]).toMatchObject({text:'Newer words',synced:false});
 });
});
