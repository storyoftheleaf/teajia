import { describe, expect, it } from 'vitest';
import { orderTagIds, stepTagList } from './teaTagList';
import { labelsToPrint } from '../../samples/SampleLabelSheet';
import { teaForTagCode } from '../../pages/TeaTagScanPage';
import type { LedgerTransaction } from '../../lib/ledgerStore';

const order = { items: [
  { id: 'l1', name: 'Dong Ding', compassEntryId: 'tea-1' },
  { id: 'l2', name: 'Dong Ding, second lot', compassEntryId: 'tea-1' },
  { id: 'l3', name: 'Shop cup' },
  { id: 'l4', name: 'Liu Bao', compassEntryId: 'tea-2' },
] } as unknown as LedgerTransaction;

describe('tags to print', () => {
  it('gives each Curate tea on an order one row', () => {
    expect(orderTagIds(order)).toEqual(['tea-1', 'tea-2']);
  });

  it('raises the count when a tea is added twice, and minus at one takes it off', () => {
    const once = stepTagList([], 'tea-1', 1);
    expect(stepTagList(once, 'tea-1', 1)).toEqual([{ id: 'tea-1', count: 2 }]);
    expect(stepTagList(once, 'tea-1', -1)).toEqual([]);
    expect(stepTagList([{ id: 'tea-1', count: 99 }], 'tea-1', 1)).toEqual([{ id: 'tea-1', count: 99 }]);
  });

  it('prints each tea as many times as its count', () => {
    const rows = [{ id: 'tea-1', count: 1 }, { id: 'tea-2', count: 3 }];
    expect(labelsToPrint(rows, new Set(['tea-1', 'tea-2']), { 'tea-2': 3 }).map(label => label.item.id)).toEqual(['tea-1', 'tea-2', 'tea-2', 'tea-2']);
  });
});

describe('a scanned tag', () => {
  const vendors = [{ id: 'wang', vendor_short_code: 'V1' }, { id: 'rui', vendor_short_code: 'V4' }];
  const entries = [
    { id: 'dong-ding', vendor_id: 'wang', vendor_tea_number: 10, category: 'tea' },
    { id: 'gaiwan', linked_customer_id: 'wang', vendor_tea_number: 10, category: 'teaware' },
    { id: 'dhp', vendor_id: 'rui', vendor_tea_number: 3, category: 'tea' },
  ];
  it('finds the tea its code names, in any case', () => {
    expect(teaForTagCode('V1T10', vendors, entries)).toBe('dong-ding');
    expect(teaForTagCode('v1o10', vendors, entries)).toBe('gaiwan');
    expect(teaForTagCode('V4T3', vendors, entries)).toBe('dhp');
  });
  it('finds nothing for a code that names no tea', () => {
    expect(teaForTagCode('V4T4', vendors, entries)).toBeNull();
    expect(teaForTagCode('V9T1', vendors, entries)).toBeNull();
    expect(teaForTagCode('V1', vendors, entries)).toBeNull();
    expect(teaForTagCode('yiwu', vendors, entries)).toBeNull();
  });
});
