import { describe, expect, it } from 'vitest';
import { openingPurchase, teaPurchaseQuote } from './shopPurchase';
import { piecePortions } from './oldPressedTea';
import type { InventoryItem } from '../types';

const tea = (overrides: Partial<InventoryItem> = {}) => ({
  id: 'tea', category: 'tea', name: 'Tea', variant: '', type: 'Red', year: '', origin: '',
  stock_g: 200, price_per_gram: '0.21', cost_price: '0', ...overrides,
}) as InventoryItem;

describe('a purchasable catalogue pack', () => {
  it('includes handling and the same whole-dollar rounding as the cart', () => {
    expect(teaPurchaseQuote(tea(), 50)).toMatchObject({ grams: 50, totalUsd: 13 });
  });
  it('offers remaining stock instead of an unavailable default pack', () => {
    expect(teaPurchaseQuote(tea({ stock_g: 20 }), 50)).toMatchObject({ grams: 20, totalUsd: 7 });
  });
  it('offers whole sealed units and never a partial remainder', () => {
    const boxed = tea({ form: 'Box', pieceWeightG: 100, soldInWholeUnits: true, stock_g: 250 });
    expect(teaPurchaseQuote(boxed, 50)).toMatchObject({ grams: 100, totalUsd: 21, unitGrams: 100 });
    expect(teaPurchaseQuote(boxed, 250)?.grams).toBe(200);
  });
  it('quotes the same largest pack that the cart accepts', () => {
    const loose = tea({ stock_g: 12000 });
    expect(teaPurchaseQuote(loose, 12000)?.grams).toBe(9999);
    const box = tea({ stock_g: 12000, form: 'Box', pieceWeightG: 100, soldInWholeUnits: true });
    expect(teaPurchaseQuote(box, 9999)?.grams).toBe(9900);
    expect(teaPurchaseQuote(box, 9899)?.grams).toBe(9900);
  });
  it('declines stock below the smallest order and unknown prices', () => {
    expect(teaPurchaseQuote(tea({ stock_g: 5 }))).toBeNull();
    expect(teaPurchaseQuote(tea({ stock_g: 0 }))).toBeNull();
    expect(teaPurchaseQuote(tea({ price_per_gram: undefined }))).toBeNull();
    expect(teaPurchaseQuote(tea({ form: 'Box', pieceWeightG: 100, soldInWholeUnits: true, stock_g: 50 }))).toBeNull();
  });
  it('keeps the whole-piece price without charging handling', () => {
    expect(teaPurchaseQuote(tea({ form: 'Cake', pieceWeightG: 200 }), 200)?.totalUsd).toBe(42);
  });

  it('opens an old brick on its quarter and any other tea on 50 g, with the amount in words', () => {
    const brick = { id: '262a3bcf-51b7-4e50-bac0-2f003e2d93c8', form: 'Brick', pieceWeightG: 240, stock_g: 575 };
    expect(openingPurchase(tea(brick))).toMatchObject({ grams: 60, words: 'Quarter brick, about 60g' });
    // A sealed one is never broken, and a tea off the list keeps its grams.
    expect(openingPurchase(tea({ ...brick, soldInWholeUnits: true }))).toMatchObject({ grams: 240, words: '240g' });
    expect(openingPurchase(tea({ ...brick, id: 'newer' }))).toMatchObject({ grams: 50, words: '50g' });
  });

  it('never promises an unbroken piece from a link that does not know the stock', () => {
    const item = tea({ id: '262a3bcf-51b7-4e50-bac0-2f003e2d93c8', form: 'Brick', pieceWeightG: 240, stock_g: 1000, stockUnknown: true });
    expect(piecePortions(item, item.stock_g).map(part => part.share)).toEqual(['Eighth', 'Quarter', 'Half']);
  });
});
