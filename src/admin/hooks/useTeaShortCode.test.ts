import { describe, expect, it } from 'vitest';
import { teaShortCodeOf } from './useTeaShortCode';

const codes = new Map([['vendor-1', 'V1'], ['vendor-13', 'V13']]);
const entries = [
  { id: 'tea-12', vendorId: 'vendor-1', vendorTeaNumber: 12, category: 'tea' },
  { id: 'pot-2', linkedCustomerId: 'vendor-13', vendorTeaNumber: 2, category: 'teaware' },
  { id: 'draft', vendorId: 'vendor-1', vendorTeaNumber: 4, category: 'tea', draftProductId: 'stock-draft' },
  { id: 'unnumbered', vendorId: 'vendor-9', vendorTeaNumber: 3, category: 'tea' },
] as any[];

describe('a shelf tea shows the code of the Curate tea it came from', () => {
  it('reads the linked tea', () => {
    expect(teaShortCodeOf({ id: 'p1', sourceCompassEntryId: 'tea-12' } as any, entries, codes)).toBe('V1T12');
  });
  it('counts teaware as objects', () => {
    expect(teaShortCodeOf({ id: 'p2', sourceCompassEntryId: 'pot-2' } as any, entries, codes)).toBe('V13O2');
  });
  it('finds a draft by the tea that made it', () => {
    expect(teaShortCodeOf({ id: 'stock-draft' } as any, entries, codes)).toBe('V1T4');
  });
  it('shows nothing without a Curate tea or a supplier number', () => {
    expect(teaShortCodeOf({ id: 'p3' } as any, entries, codes)).toBeNull();
    expect(teaShortCodeOf({ id: 'p4', sourceCompassEntryId: 'unnumbered' } as any, entries, codes)).toBeNull();
  });
});
