import { describe, expect, it } from 'vitest';
import type { Product } from '../../../types';
import { planCount, walkPart } from './shelfWalk';

const tea = (patch: Partial<Product>) => ({ id: 'p', type: 'Red', status: 'Active', stockGrams: 0, quantityUnits: 0, imageUrl: '', inventoryPurpose: 'working', ...patch }) as Product;
const split = (shop: number, house: number) => ({ places: [{ id: 's', name: 'The shop', amount: shop }, { id: 'h', name: "Adrian's house", amount: house }] });

describe('what is on the shelf walk', () => {
  it('asks for an amount nobody has said, drafts included', () => {
    expect(walkPart(tea({ status: 'Draft' }))).toBe('teas');
    expect(walkPart(tea({ type: 'Teaware' }))).toBe('wares');
    expect(walkPart(tea({ inventoryPurpose: 'personal' }))).toBe('chest');
  });
  it('leaves out what is archived, a sample, sold out or counted at zero', () => {
    expect(walkPart(tea({ status: 'Archived' }))).toBeNull();
    expect(walkPart(tea({ inventoryPurpose: 'sample' }))).toBeNull();
    expect(walkPart(tea({ status: 'Sold Out' }))).toBeNull();
    expect(walkPart(tea({ stockVerifiedAt: '2026-12-01', stockKnownAt: '2026-12-01' }))).toBeNull();
  });
  it('asks only for a photo once a shop tea is counted, and never for a private one', () => {
    const counted = { stockGrams: 200, stockVerifiedAt: '2026-12-01', stockKnownAt: '2026-12-01' };
    expect(walkPart(tea(counted))).toBe('photos');
    expect(walkPart(tea({ ...counted, imageUrl: '/a.jpg' }))).toBeNull();
    expect(walkPart(tea({ ...counted, inventoryPurpose: 'personal' }))).toBeNull();
  });
});

describe('what a spoken count comes to', () => {
  it('counts where he stands when no place is said, and keeps the other place', () => {
    expect(planCount(split(0, 0), [{ placeId: null, amount: 230 }], 's', 'g')).toMatchObject({ total: 230, says: '230 g at The shop' });
    expect(planCount(split(500, 140), [{ placeId: null, amount: 230 }], 's', 'g')).toMatchObject({ total: 370, says: "230 g at The shop, 140 g at Adrian's house. 370 g in all" });
  });
  it('takes both places when both are said', () => {
    expect(planCount(split(0, 0), [{ placeId: 's', amount: 1230 }, { placeId: 'h', amount: 140 }], 'h', 'g').amounts)
      .toEqual([{ place_id: 's', amount: 1230 }, { place_id: 'h', amount: 140 }]);
  });
  it('says pieces for teaware, zero included, and works in a shop with no places', () => {
    expect(planCount(split(0, 0), [{ placeId: null, amount: 0 }], 's', 'unit').says).toBe('0 pieces at The shop');
    expect(planCount({ places: [] }, [{ placeId: null, amount: 1 }], null, 'unit')).toEqual({ total: 1, amounts: [], says: '1 piece' });
  });
});
