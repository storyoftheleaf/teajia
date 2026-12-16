import type { CartItem, InventoryItem } from '../types';
import { sellUnitOf, wholePieceOf } from './teaPricing';

/**
 * What a cart line takes from the shop's catalogue to price itself: the rate,
 * a fixed pack price, and the piece sizes the pricing curve reads.
 *
 * One reading for the moment a tea is added (App.tsx) and for the moment the
 * order opens again (`repricePublicCart` in store.ts), so a basket kept in the
 * browser for a week is priced the way the shop page prices it today.
 */
export function cartPricingOf(item: InventoryItem): Pick<CartItem, 'pricePerGram' | 'exactPackPriceUsd' | 'wholePieceGrams' | 'unitGrams'> {
  const isTea = item.category === 'tea';
  // price_50g is the per-piece price for teaware (legacy field name).
  const pricePerGram = parseFloat((isTea ? item.price_per_gram : item.price_50g) || '0');
  const sellUnit = isTea ? sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits) : null;
  return {
    pricePerGram,
    exactPackPriceUsd: item.exactPackPriceUsd,
    /* A sealed unit ships as it is, exactly as an unbroken cake does, so the
       cart prices it the same way. */
    wholePieceGrams: isTea ? (sellUnit ?? wholePieceOf(item.form, item.pieceWeightG))?.grams : undefined,
    unitGrams: sellUnit?.grams,
  };
}

/** True when the catalogue can price this tea today. */
export function catalogueCanPrice(item: InventoryItem): boolean {
  if (item.exactPackPriceUsd != null) return true;
  const price = parseFloat((item.category === 'tea' ? item.price_per_gram : item.price_50g) || '');
  return Number.isFinite(price) && price > 0;
}
