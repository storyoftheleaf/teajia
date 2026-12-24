import { describe, expect, it } from 'vitest';
import { createAsyncResultGuard, loadTrackingRequest, matchesOrderRequest, orderDisplayItems, receiptItems, trackingItemQuantity } from './orderTrackingDomain';

describe('order tracking stale response guard', () => {
  it('prevents an older request from applying after cleanup', () => {
    const older = createAsyncResultGuard();
    expect(older.isCurrent()).toBe(true);

    older.cancel();

    expect(older.isCurrent()).toBe(false);
    expect(createAsyncResultGuard().isCurrent()).toBe(true);
  });
});

describe('guest tracking recovery', () => {
  it('distinguishes a real 404 from offline and server failures, then recovers on retry', async () => {
    expect(await loadTrackingRequest(async () => null)).toEqual({ status: 'missing' });
    for (const error of [new TypeError('Failed to fetch'), new Error('503')]) {
      expect(await loadTrackingRequest(async () => { throw error; })).toEqual({ status: 'unavailable' });
    }
    const inquiry = { ref_number: 'TJ-123' };
    expect(await loadTrackingRequest(async () => inquiry)).toEqual({ status: 'found', inquiry });
  });

  it('preserves requested packing and reads older rows as a single weight', () => {
    expect(trackingItemQuantity({ category: 'tea', quantityGrams: 50, packGrams: 25, packs: 2 })).toBe('2 × 25g');
    expect(trackingItemQuantity({ category: 'tea', quantityGrams: 50 })).toBe('50g');
    expect(trackingItemQuantity({ category: 'tea', quantityGrams: 50, packGrams: 25, packs: 0 })).toBe('50g');
    expect(trackingItemQuantity({ category: 'teaware', quantityGrams: 2 })).toBe('×2');
  });
});

describe('the receipt after an order is saved', () => {
  const basket = [
    { id: 'tea', name: 'Ya Bao Cake', variant: 'Ya Bao Cake', quantityGrams: 50, packGrams: 25, packs: 2, totalPrice: 36 },
    { id: 'tea', name: 'Ya Bao Cake', variant: 'Ya Bao Cake', quantityGrams: 50, packGrams: 50, packs: 1, totalPrice: 33 },
  ];
  const saved = [
    { id: 'line-1', product_id: 'tea', name: 'Ya Bao Cake (2 × 25 g)', quantity: 50, quantity_unit: 'g' as const, unit_price_usd: 0.72, line_total_usd: 36 },
    { id: 'line-2', product_id: 'tea', name: 'Ya Bao Cake (50 g)', quantity: 50, quantity_unit: 'g' as const, unit_price_usd: 0.68, line_total_usd: 34 },
  ];

  it('gives each saved line its own packing when one tea is ordered twice at the same weight', () => {
    expect(receiptItems(basket, saved).map(item => [item.packs, item.packGrams, item.totalPrice])).toEqual([[2, 25, 36], [1, 50, 34]]);
    // The shop may answer in any order; each price still lands on its own pack.
    expect(receiptItems(basket, [...saved].reverse()).map(item => [item.packs, item.packGrams, item.totalPrice])).toEqual([[1, 50, 34], [2, 25, 36]]);
  });

  it('collapses only identical lines and keeps changed names, packs, prices and quantities visible', () => {
    const requested = orderDisplayItems({ items_json: JSON.stringify([{ ...basket[0], category: 'tea' }]) });
    const same = orderDisplayItems({ invoice_items: [saved[0]] });
    expect(matchesOrderRequest(requested, same)).toBe(true);
    for (const change of [{ name: 'Different tea' }, { name: 'Ya Bao Cake (50 g)' }, { id: 'other' }, { totalPrice: 37 }, { quantityGrams: 100 }]) {
      expect(matchesOrderRequest(requested, [{ ...same[0], ...change }])).toBe(false);
    }
    expect(matchesOrderRequest(requested, [])).toBe(false);
  });

  it('recognizes the invoice packing on multiple pieces of teaware', () => {
    const requested = orderDisplayItems({ items_json: JSON.stringify([
      { id: 'cup', name: 'Cup', category: 'ware', quantityGrams: 2, packGrams: 1, packs: 2, totalPrice: 30 },
    ]) });
    const agreed = orderDisplayItems({ invoice_items: [
      { id: 'ware', product_id: 'cup', name: 'Cup (2 × 1 pcs)', quantity: 2, quantity_unit: 'unit', unit_price_usd: 15, line_total_usd: 30 },
    ] });
    expect(matchesOrderRequest(requested, agreed)).toBe(true);
    expect(matchesOrderRequest(requested, [{ ...agreed[0], name: 'Cup (2 pcs)' }])).toBe(false);
  });

  it('keeps the basket name and takes the price the shop saved', () => {
    const [, second] = receiptItems(basket, saved);
    expect(second.name).toBe('Ya Bao Cake');
    expect(second.totalPrice).toBe(34);
  });

  it('falls back to the saved name for a line the basket did not hold', () => {
    expect(receiptItems([], saved)[0]).toMatchObject({ name: 'Ya Bao Cake (2 × 25 g)', variant: '' });
  });
});
