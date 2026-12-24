import { describe, expect, it } from 'vitest';
import { belongsInList, pickerListFor, supplierKindReader } from './supplierKinds';

const shelf = [
  { vendor: 'Taobao', vendorId: 'v13', type: 'Teaware', status: 'Active' },
  { vendor: 'Taobao', vendorId: 'v13', type: 'Teaware', status: 'Active' },
  { vendor: 'Linda', vendorId: 'v2', type: 'Oolong', status: 'Active', inventoryPurpose: 'working' as const },
  { vendor: 'SongYun', vendorId: 'v27', type: 'Puerh', status: 'Active', inventoryPurpose: 'personal' as const },
  { vendor: 'Lao Cheng', vendorId: 'v17', type: 'Puerh', status: 'Active' },
  { vendor: 'Lao Cheng', vendorId: 'v17', type: 'Teaware', status: 'Active' },
  { vendor: 'Gone', type: 'Teaware', status: 'Archived' },
];

describe('supplier kinds', () => {
  const kindsOf = supplierKindReader(shelf, [{ vendorName: 'Kiln Friend', category: 'teaware' }]);

  it('keeps a teaware-only seller out of the tea list', () => {
    expect(belongsInList(kindsOf({ id: 'v13', name: 'Taobao' }), 'tea')).toBe(false);
    expect(belongsInList(kindsOf({ id: 'v13', name: 'Taobao' }), 'teaware')).toBe(true);
  });

  it('keeps a tea-only seller out of the teaware list', () => {
    expect(belongsInList(kindsOf({ id: 'v2', name: 'Linda' }), 'tea')).toBe(true);
    expect(belongsInList(kindsOf({ id: 'v2', name: 'Linda' }), 'teaware')).toBe(false);
  });

  it('shows someone who sells both in both', () => {
    expect(belongsInList(kindsOf({ id: 'v17', name: 'Lao Cheng' }), 'tea')).toBe(true);
    expect(belongsInList(kindsOf({ id: 'v17', name: 'Lao Cheng' }), 'teaware')).toBe(true);
  });

  it('keeps the private cabinet\'s people out of the sellers until asked for', () => {
    const songYun = kindsOf({ id: 'v27', name: 'SongYun' });
    expect(belongsInList(songYun, 'tea')).toBe(false);
    expect(belongsInList(songYun, 'teaware')).toBe(false);
    expect(belongsInList(songYun, 'tea', { cabinet: true })).toBe(true);
  });

  it('counts a piece being sourced in Curate, and treats a new card as a tea seller', () => {
    expect(belongsInList(kindsOf({ name: 'Kiln Friend' }), 'teaware')).toBe(true);
    expect(belongsInList(kindsOf({ name: 'Brand New' }), 'tea')).toBe(true);
    expect(belongsInList(kindsOf({ name: 'Brand New' }), 'teaware')).toBe(false);
  });

  it('ignores archived stock', () => {
    expect(kindsOf({ name: 'Gone' }).size).toBe(0);
  });

  it('picks the list from the product being given a supplier', () => {
    expect(pickerListFor({ type: 'Teaware' })).toEqual({ list: 'teaware', cabinet: false });
    expect(pickerListFor({ type: 'Oolong', inventoryPurpose: 'personal' })).toEqual({ list: 'tea', cabinet: true });
    expect(pickerListFor({ type: 'Oolong' })).toEqual({ list: 'tea', cabinet: false });
  });
});
