import { beforeEach, describe, expect, it } from 'vitest';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { startShelfTeaRecord } from './shelfTeaRecord';

const tea = { id: 'shelf-1', givenName: 'Morning Red', productName: 'Red 12', type: 'Red', vendor: 'Lin', vendorId: 'v-lin' } as const;

describe('starting the record of a tea already on the shelf', () => {
  beforeEach(() => useTeaCompassStore.setState({ entries: [], pendingEntries: [], sessionEntryIds: [], activeEntryId: null, lastVendorId: 'v-other', lastVendorName: 'Other' }));

  it('is linked to the tea and filled with its own name, type and supplier', () => {
    const { id, saved } = startShelfTeaRecord(tea);
    expect(saved).toBe(false);
    expect(useTeaCompassStore.getState().getEntry(id)).toMatchObject({ draftProductId: 'shelf-1', name: 'Red 12', shopName: 'Morning Red', type: 'Red', vendorName: 'Lin', vendorId: 'v-lin' });
  });
  it('never borrows the last supplier used, and leaves an unknown type open', () => {
    const { id } = startShelfTeaRecord({ ...tea, type: 'Misc', vendor: undefined, vendorId: undefined } as unknown as Parameters<typeof startShelfTeaRecord>[0]);
    const entry = useTeaCompassStore.getState().getEntry(id);
    expect([entry?.vendorName, entry?.vendorId, entry?.type]).toEqual([undefined, undefined, undefined]);
  });
  it('opens the one already begun, then the one kept, never a second', () => {
    const first = startShelfTeaRecord(tea);
    expect(startShelfTeaRecord(tea)).toEqual({ id: first.id, saved: false });
    useTeaCompassStore.getState().commitEntry(first.id);
    expect(startShelfTeaRecord(tea)).toEqual({ id: first.id, saved: true });
    expect(useTeaCompassStore.getState().pendingEntries).toHaveLength(0);
  });
  it('knows the record the tea already names', () => {
    expect(startShelfTeaRecord({ ...tea, sourceCompassEntryId: 'entry-1' })).toEqual({ id: 'entry-1', saved: true });
    expect(useTeaCompassStore.getState().pendingEntries).toHaveLength(0);
  });
  it('reads Stock\'s longer Puer names', () => {
    const { id } = startShelfTeaRecord({ ...tea, type: 'Sheng Puer' } as unknown as Parameters<typeof startShelfTeaRecord>[0]);
    expect(useTeaCompassStore.getState().getEntry(id)?.type).toBe('Sheng');
  });
  it('starts a piece of teaware as teaware', () => {
    const { id } = startShelfTeaRecord({ ...tea, type: 'Teaware' } as unknown as Parameters<typeof startShelfTeaRecord>[0]);
    expect(useTeaCompassStore.getState().getEntry(id)?.category).toBe('teaware');
  });
});
