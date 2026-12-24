import { describe, expect, it } from 'vitest';
import { productOffers } from './productOffers';
import { quoteGrams } from './teaPricing';

const tea = { isWare: false, pricePerGram: 0.72, unitPrice: null, stock: 120 };

describe('the amounts a tea is sold in', () => {
  it('prices each amount in stock as the page charges it', () => {
    expect(productOffers(tea).offers).toEqual([25, 50, 100].map(quantity => ({ quantity, totalUsd: quoteGrams(0.72, quantity).totalUsd })));
  });

  it('offers a sealed tea by its unit only', () => {
    expect(productOffers({ ...tea, stock: 250, form: 'Box', pieceWeightG: 100, soldInWholeUnits: true }).offers.map(offer => offer.quantity)).toEqual([100, 200]);
  });

  it('keeps a typed zero and offers nothing for a missing price', () => {
    expect(productOffers({ ...tea, pricePerGram: 0 }).priceKnown).toBe(true);
    expect(productOffers({ ...tea, pricePerGram: NaN })).toMatchObject({ priceKnown: false, offers: [] });
    expect(productOffers({ ...tea, isWare: true, unitPrice: null })).toMatchObject({ priceKnown: false, offers: [] });
  });

  it('prices teaware by the piece', () => {
    expect(productOffers({ isWare: true, pricePerGram: NaN, unitPrice: 40, stock: 1 }).offers).toEqual([{ quantity: 1, totalUsd: 40 }]);
  });
});
