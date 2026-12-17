import { describe, expect, it } from 'vitest';
import { needsCountBeforePublishing, placeWrites, teaPlace } from './TeaPlace';

const base = { inventoryPurpose: 'working' as const, isSample: false, isPersonal: false, status: 'Active' as const, isPublic: true, shownInShop: true };

describe('teaPlace', () => {
  it('names one place for every tea', () => {
    expect(teaPlace(base)).toBe('published');
    expect(teaPlace({ ...base, shownInShop: false })).toBe('shop');
    expect(teaPlace({ ...base, status: 'Draft' })).toBe('shop');
    expect(teaPlace({ ...base, inventoryPurpose: 'personal' })).toBe('private');
    expect(teaPlace({ ...base, inventoryPurpose: null, isPersonal: true })).toBe('private');
    expect(teaPlace({ ...base, inventoryPurpose: 'sample' })).toBe('sample');
  });
});

describe('placeWrites', () => {
  it('takes a live tea to private by hiding it first', () => {
    expect(placeWrites(base, 'private')).toEqual([
      { field: 'shownInShop', value: false },
      { field: 'isPublic', value: false },
      { field: 'inventoryPurpose', value: 'personal' },
    ]);
  });
  it('takes a live tea back to shop without touching its purpose', () => {
    expect(placeWrites(base, 'shop')).toEqual([{ field: 'shownInShop', value: false }]);
  });
  it('brings a private tea back to shop', () => {
    expect(placeWrites({ ...base, inventoryPurpose: 'personal', isPublic: false, shownInShop: false }, 'shop'))
      .toEqual([{ field: 'inventoryPurpose', value: 'working' }]);
  });
});

describe('needsCountBeforePublishing', () => {
  it('holds a Shop tea back until it has been counted by hand', () => {
    const shop = { ...base, shownInShop: false, type: 'Red' as const, stockVerifiedAt: null };
    expect(needsCountBeforePublishing(shop)).toBe(true);
    expect(needsCountBeforePublishing({ ...shop, stockVerifiedAt: '2026-12-16T10:00:00Z' })).toBe(false);
    expect(needsCountBeforePublishing({ ...shop, type: 'Teaware' as const })).toBe(false);
    expect(needsCountBeforePublishing({ ...base, type: 'Red' as const, stockVerifiedAt: null })).toBe(false);
  });
});
