/**
 * The amounts a tea or piece is actually sold in, priced as the page charges
 * them. Read by the tea's page (ProductPage) and by the edge when it tells a
 * search engine the price (functions/searchEdge.ts), so the two never differ.
 */
import { piecePortions } from './oldPressedTea';
import { quoteGrams, sellUnitOf, wholePieceOf } from './teaPricing';
import { teawareOrderSizes } from './teawareOrder';

export interface OfferSource {
  id?: string;
  isWare: boolean;
  /** Dollars a gram, for tea. */
  pricePerGram: number;
  /** Dollars a piece, for teaware. */
  unitPrice: number | null;
  /** Grams for tea, pieces for teaware. */
  stock: number;
  form?: string;
  pieceWeightG?: number;
  soldInWholeUnits?: boolean;
  /** Another shop's fixed price for the whole pack. */
  exactPackPriceUsd?: number | null;
}

/** Each amount with its total. Empty when the price is unknown or nothing that size is in stock. */
export function productOffers(source: OfferSource) {
  const { isWare, pricePerGram, unitPrice, exactPackPriceUsd } = source;
  const priceKnown = isWare ? unitPrice != null : Number.isFinite(pricePerGram) && pricePerGram >= 0;
  const most = Math.max(5, Math.floor(source.stock || 0));
  // A tea sold in sealed units quotes those units: a 25 g offer for a tea that
  // only exists as a 100 g box is an amount nobody can buy.
  const sellUnit = isWare ? undefined : sellUnitOf(source.form, source.pieceWeightG, source.soldInWholeUnits);
  // A really old piece quotes its parts, the amounts its page sells.
  const parts = isWare || !source.id ? [] : piecePortions({ ...source, id: source.id }, source.stock ?? 0);
  const sizes = isWare
    ? teawareOrderSizes(Math.max(1, Math.floor(source.stock || 0)))
    : sellUnit
      ? [1, 2, 3, 4].map(n => n * sellUnit.grams).filter(p => p <= most)
      : parts.length ? parts.map(part => part.grams) : [25, 50, 100, 250].filter(p => p <= most);
  // A sealed unit, or a pressed cake, brick or tuo by weight: `quoteGrams`
  // needs it to know when an amount carries no handling fee.
  const wholePiece = isWare ? undefined : sellUnit ?? wholePieceOf(source.form, source.pieceWeightG);
  const totalFor = (quantity: number) => unitPrice != null ? unitPrice * quantity :
    (exactPackPriceUsd ?? quoteGrams(pricePerGram, quantity, { wholePieceGrams: wholePiece?.grams }).totalUsd);
  return {
    priceKnown,
    offers: (priceKnown ? sizes : []).map(quantity => ({ quantity, totalUsd: totalFor(quantity) })),
    totalFor,
  };
}
