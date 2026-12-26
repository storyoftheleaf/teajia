import { describe, expect, it } from 'vitest';
import type { TeaCompassEntry } from '../../../components/curate/types';
import type { CuratePurchaseReceipt } from '../../../lib/api';
import type { Product } from '../../types';
import { needsTitle, needsYouRows, shelfWaits } from './needsYouRows';

const entry = (id: string, over: Partial<TeaCompassEntry> = {}) => ({
  id, name: id, category: 'tea', status: 'noted', priceCurrency: 'Yuan', quantity: 1, notes: '', photos: [], audioClips: [],
  createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', synced: true, ...over,
} as TeaCompassEntry);
const sample = (id: string, over: Partial<TeaCompassEntry> = {}) => entry(id, { isSample: true, sampleState: 'received', ...over });
const tasted = { sampleState: 'received', isSample: true, tasting: { score: 8 } } as Partial<TeaCompassEntry>;
const came = (entryId: string, quantity: number, unit: 'g' | 'unit' = 'g') => ({ id: `r-${entryId}-${unit}`, compass_entry_id: entryId, status: 'pending', quantity, unit } as CuratePurchaseReceipt);
const read = (over: Partial<Parameters<typeof needsYouRows>[0]>) => needsYouRows({
  entries: [], products: [], proposals: [], purchaseStatusFor: () => 'none', wares: false, held: new Set(), ...over,
});

describe('what waits before the shop', () => {
  it('gives each tea to one group, its card and its shelf record once, and keeps wares apart', () => {
    const shelf = (id: string, over: Partial<Product>) => ({ id, productName: id, type: 'Oolong', status: 'Draft', inventoryPurpose: 'working', stockGrams: 100, costAmount: 1, quantityPurchased: 100, description: '', ...over }) as unknown as Product;
    const groups = shelfWaits({ wares: false, proposals: [], purchaseStatusFor: () => 'none',
      entries: [entry('mine', { ...tasted, decision: 'selected', draftProductId: 'p-1' }), entry('chosen', { ...tasted, decision: 'selected' })],
      products: [shelf('p-1', { sourceCompassEntryId: 'mine' }), shelf('p-2', {}), shelf('cup', { type: 'Teaware' as Product['type'], quantityUnits: 2 })] });
    expect(groups.map(group => [group.id, group.rows.length])).toEqual([['stock', 1], ['writeup', 2]]);
    expect(groups[1].rows.map(row => row.id)).toEqual(['p-1', 'p-2']);
  });
});

describe('what needs a decision in Stock', () => {
  it('holds arrivals, samples to taste and tasted teas, each once', () => {
    const { rows, count } = read({
      entries: [entry('came', { decision: 'selected' }), sample('untasted', { sampleGrams: 12 }), entry('tasted', tasted), entry('wanted', { ...tasted, decision: 'selected' })],
      proposals: [came('came', 1400)],
    });
    expect(rows.map(row => [row.needsEntryId, row.needs, row.needsAmountText])).toEqual([['came', 'arrival', '1,400 g'], ['untasted', 'taste', '12 g'], ['tasted', 'decide', '']]);
    expect(count).toBe(3);
  });

  it('keeps an answered tea in its place until the list is left, without counting it', () => {
    const entries = [entry('no', { ...tasted, status: 'pass' })];
    expect(read({ entries }).rows).toEqual([]);
    const held = read({ entries, held: new Set(['no']) });
    expect(held.rows.map(row => row.needs)).toEqual(['decide']);
    expect(held.count).toBe(0);
  });

  it('wears the shelf record it belongs to, and shows what came rather than what is there', () => {
    const shelf = { id: 'p-1', sourceCompassEntryId: 'came', productName: 'Shelf name', stockGrams: 90, status: 'Active', inventoryPurpose: 'working' } as unknown as Product;
    const [row] = read({ entries: [entry('came', { draftProductId: 'p-1' })], products: [shelf], proposals: [came('came', 500)] }).rows;
    expect(row).toMatchObject({ id: 'p-1', productName: 'Shelf name', needsAmount: 500 });
  });

  it('keeps wares on their own side, counted in pieces and tried', () => {
    const entries = [entry('cup', { category: 'teaware' }), sample('leaf')];
    const { rows } = read({ entries, proposals: [came('cup', 1, 'unit')], wares: true });
    expect(rows.map(row => [row.needsEntryId, row.needsAmountText])).toEqual([['cup', '1 piece']]);
    expect(needsTitle('decide', true)).toBe('Tried, want it?');
    expect(needsTitle('decide', false)).toBe('Tasted, want it?');
  });

  it('never shows a row with no name', () => {
    expect(read({ entries: [sample('x', { name: '' })] }).rows[0].productName).toBe('Unnamed tea');
  });
});
