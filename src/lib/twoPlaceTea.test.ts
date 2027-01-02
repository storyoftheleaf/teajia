import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '../types';
import { oldPieceLine } from './oldPieceWords';
import { piecePortions } from './oldPressedTea';
import { teaPurchaseQuote } from './shopPurchase';
import { twoPlaceOrder, twoPlaceStock } from './twoPlaceTea';

const ID = '3c4b0a11-12a4-4536-a1e0-9279253e686c';
const cake = (stock_g: number) => ({ id: ID, form: 'Cake', pieceWeightG: 357, stock_g }) as InventoryItem;
const shares = (stock_g: number, limit = stock_g) => piecePortions(cake(stock_g), limit).map(part => `${part.share} ${part.from}`);
const line = (packGrams: number, extra = {}) => ({ id: ID, packGrams, packs: 1, pieceGrams: 357, ...extra });
const other = { id: 'other', packGrams: 50, packs: 1 };

describe('a tea kept in Hong Kong and in Bali', () => {
  it('reads unbroken cakes and the open one from the one stock number', () => {
    expect(twoPlaceStock(357, 6 * 357 + 300)).toEqual({ whole: 6, openG: 300 });
  });

  it('offers the whole cake from Hong Kong and only the parts the open cake still has', () => {
    expect(shares(6 * 357 + 300)).toEqual([
      'Eighth in person in Bali', 'Quarter in person in Bali', 'Half in person in Bali', 'Whole ships from Hong Kong',
    ]);
    expect(shares(6 * 357 + 100)).toEqual(['Eighth in person in Bali', 'Quarter in person in Bali', 'Whole ships from Hong Kong']);
    expect(shares(2 * 357)).toEqual(['Whole ships from Hong Kong']);
    expect(shares(300)).toEqual(['Eighth in person in Bali', 'Quarter in person in Bali', 'Half in person in Bali']);
    // The cart's 9,999 g pack limit never changes what the open cake is thought to hold.
    expect(shares(40 * 357 + 300, 9999)).toHaveLength(4);
  });

  it('ships one whole cake by itself and keeps a part in Bali', () => {
    expect(twoPlaceOrder([other])).toEqual({ goes: null, problem: null });
    expect(twoPlaceOrder([line(357)])).toEqual({ goes: 'ships', problem: null });
    expect(twoPlaceOrder([line(357, { packs: 2 })]).problem).toMatch(/one at a time/);
    expect(twoPlaceOrder([line(714)]).problem).toMatch(/Choose a whole cake/);
    expect(twoPlaceOrder([line(100)]).problem).toMatch(/Choose a whole cake/);
    expect(twoPlaceOrder([line(357, { pieceGrams: null })]).problem).toMatch(/not ready/);
    expect(twoPlaceOrder([line(357), other]).problem).toMatch(/by itself/);
    expect(twoPlaceOrder([line(357, { stockG: 300 })]).problem).toMatch(/no whole cake/);
    expect(twoPlaceOrder([line(89), other])).toEqual({ goes: 'bali', problem: null });
    expect(twoPlaceOrder([line(178, { stockG: 357 + 100 })]).problem).toMatch(/About 100 g/);
    expect(twoPlaceOrder([line(44, { stockG: 357 })]).problem).toMatch(/finished/);
    // Three halves weigh more than a cake and are still parts.
    expect(twoPlaceOrder([line(178, { packs: 3, stockG: 3 * 357 + 300 })])).toMatchObject({ goes: 'bali', problem: expect.stringMatching(/About 300 g/) });
  });

  it('says both on the page', () => {
    expect(oldPieceLine(cake(1000))).toBe('A whole cake is about 357 grams and ships from Hong Kong, one to an order. One more is open in Bali, where you can have part of it in person.');
    expect(oldPieceLine(cake(714))).toBe('A whole cake is about 357 grams and ships from Hong Kong, one to an order.');
    expect(oldPieceLine(cake(300))).toBe('A whole cake is about 357 grams. One is open in Bali, where you can have part of it in person.');
  });

  it('never quotes an amount it does not sell', () => {
    const priced = (stock_g: number) => ({ ...cake(stock_g), price_per_gram: '0.17', category: 'tea' }) as InventoryItem;
    expect(teaPurchaseQuote(priced(3 * 357 + 300), 50)?.grams).toBe(44);
    expect(teaPurchaseQuote(priced(3 * 357 + 300), 300)?.grams).toBe(357);
    expect(teaPurchaseQuote(priced(40))).toBeNull();
    expect(teaPurchaseQuote({ ...priced(3 * 357), pieceWeightG: undefined })).toBeNull();
  });
});
