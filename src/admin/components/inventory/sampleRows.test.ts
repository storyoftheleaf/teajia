import { describe, expect, it } from 'vitest';
import { joinItemCode, productSampleHolding, sampleQuote, sampleQuotePerGramUsd, splitItemCode } from './sampleRows';
import type { Product } from '../../types';

describe('supplier quotes on the Samples sheet', () => {
  const gift = { id: 'gift', sourceCompassEntryId: 'tea', costAmount: 0, costCurrency: 'UNK', quantityPurchased: 8.25 } as Product;
  const live = { id: 'tea', priceAmount: 80, priceCurrency: 'Yuan', pricePerUnitGrams: 100 } as const;
  const rates = [{ currency: 'CNY', rateToUSD: 8 }];

  it('shows the quote on a linked gift, independent of its acquisition cost and received weight', () => {
    const quote = sampleQuote(gift, live);
    expect(quote).toEqual({ amount: 80, grams: 100, currency: 'Yuan' });
    expect(sampleQuotePerGramUsd(quote, rates)).toBe(0.1);
    expect(sampleQuotePerGramUsd(quote, [])).toBeNull();
    expect(productSampleHolding(gift, 'tea', live).entry).toMatchObject({ price_amount: 80, price_per_unit_grams: 100, price_currency: 'Yuan' });
  });

  it('does not present purchase cost as a missing or unloaded linked quote', () => {
    expect(sampleQuote(gift, null)).toBeNull();
    expect(productSampleHolding(gift, 'tea').entry.price_amount).toBeNull();
    const blank = sampleQuote(gift, { ...live, priceAmount: undefined, pricePerUnitGrams: undefined });
    expect(blank).toEqual({ amount: null, grams: null, currency: 'Yuan' });
    expect(sampleQuotePerGramUsd(blank, rates)).toBeNull();
  });

  it('preserves a typed zero, and leaves a product-only sample on its own recorded figures', () => {
    const free = sampleQuote(gift, { ...live, priceAmount: 0 });
    expect(free?.amount).toBe(0);
    expect(sampleQuotePerGramUsd(free, rates)).toBe(0);
    const only = sampleQuote({ ...gift, sourceCompassEntryId: undefined }, null);
    expect(only).toEqual({ amount: 0, grams: 8.25, currency: 'UNK' });
    expect(sampleQuotePerGramUsd(only, rates)).toBeNull();
  });
});

describe('item codes', () => {
  it('takes the code off the front of the name, and puts it back on save', () => {
    expect(splitItemCode('LKY-PE1 Palace Pu Erh Tea')).toEqual({ code: 'LKY-PE1', name: 'Palace Pu Erh Tea' });
    expect(joinItemCode('LKY-PE1', 'Palace Puer')).toBe('LKY-PE1 Palace Puer');
  });
  it('leaves an ordinary name alone', () => {
    expect(splitItemCode('1958 Aged Raw')).toEqual({ code: null, name: '1958 Aged Raw' });
    expect(splitItemCode('Da Hong Pao')).toEqual({ code: null, name: 'Da Hong Pao' });
    expect(joinItemCode(null, ' Da Hong Pao ')).toBe('Da Hong Pao');
  });
});
