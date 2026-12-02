import { describe, expect, it } from 'vitest';
import { tagItemsFor, teaTagUrl } from './TeaTagSheet';
import { labelsToPrint } from '../../samples/SampleLabelSheet';
import type { LedgerTransaction } from '../../lib/ledgerStore';

const order = { counterpartyName: 'Wang', items: [
  { id: 'l1', name: 'Dong Ding', compassEntryId: 'tea-1' },
  { id: 'l2', name: 'Dong Ding, second lot', compassEntryId: 'tea-1' },
  { id: 'l3', name: 'Shop cup' },
  { id: 'l4', name: 'Liu Bao', compassEntryId: 'tea-2' },
] } as unknown as LedgerTransaction;

describe('tea tags for an order', () => {
  it('gives each Curate tea on the order one tag', () => {
    expect(tagItemsFor(order).map(item => item.id)).toEqual(['tea-1', 'tea-2']);
  });

  it('prints each picked tag as many times as asked', () => {
    const items = tagItemsFor(order);
    expect(labelsToPrint(items, new Set(['tea-1', 'tea-2']), { 'tea-2': 3 }).map(label => label.item.id)).toEqual(['tea-1', 'tea-2', 'tea-2', 'tea-2']);
    expect(labelsToPrint(items, new Set(['tea-2']), {}).map(label => label.key)).toEqual(['tea-2:0']);
  });

  it('opens the tea in the Library when scanned', () => {
    expect(teaTagUrl('https://teajia.com', 'tea 1')).toBe('https://teajia.com/admin/compass?tab=library&entry=tea%201');
  });
});
