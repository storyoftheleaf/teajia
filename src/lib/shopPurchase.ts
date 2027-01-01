import type { InventoryItem } from '../types';
import { openingPart, pieceWeightWords } from './oldPressedTea';
import { isTwoPlaceTea } from './twoPlaceTea';
import { maximumCartPackGrams, minimumOrderGrams, quoteGrams, sellUnitOf, snapToUnit, TEA_PRICING, wholePieceOf } from './teaPricing';

export const ORDERS_PAUSED_MESSAGE = 'Ordering is paused while we count this tea.';

/** One complete pack quote, shared by the catalogue and product page. */
export function teaPurchaseQuote(item: InventoryItem, preferredGrams = 50) {
  if (item.ordersPaused) return null;
  // A tea in two places sells by the whole cake or the part, never by the gram.
  if (isTwoPlaceTea(item.id)) {
    const wanted = Number.isFinite(preferredGrams) ? preferredGrams : 0;
    const part = openingPart(item, item.stock_g, wanted);
    if (!part) return null;
    preferredGrams = part.grams;
  }
  const pricePerGram = Number.parseFloat(item.price_per_gram ?? '');
  const sellUnit = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits);
  if (item.exactPackPriceUsd != null) {
    if (!sellUnit || item.stock_g < sellUnit.grams) return null;
    return {
      grams: sellUnit.grams,
      leafUsd: item.exactPackPriceUsd,
      handlingUsd: 0,
      totalUsd: item.exactPackPriceUsd,
      unitGrams: sellUnit.grams,
      wholePieceGrams: sellUnit.grams,
    };
  }
  const stock = Math.min(Math.floor(item.stock_g ?? 0), maximumCartPackGrams(sellUnit?.grams));
  const minimum = minimumOrderGrams(sellUnit?.grams);
  if (!Number.isFinite(pricePerGram) || pricePerGram < 0 || stock < minimum) return null;
  const requested = Number.isFinite(preferredGrams) ? Math.round(preferredGrams) : minimum;
  const grams = sellUnit
    ? snapToUnit(requested, sellUnit.grams, stock)
    : Math.min(stock, Math.max(minimum, requested));
  const wholePiece = sellUnit ?? wholePieceOf(item.form, item.pieceWeightG);
  const quote = quoteGrams(pricePerGram, grams, { wholePieceGrams: wholePiece?.grams });
  const handlingUsd = quote.whole ? 0 : TEA_PRICING.handlingUsd;
  return {
    grams,
    leafUsd: quote.totalUsd - handlingUsd,
    handlingUsd,
    totalUsd: Math.ceil(quote.totalUsd),
    unitGrams: sellUnit?.grams,
    wholePieceGrams: wholePiece?.grams,
  };
}

/**
 * The amount a tea opens on wherever it shows one price: about 50 g, or for a
 * really old piece the part nearest to that, with how the amount is said.
 */
export function openingPurchase(item: InventoryItem) {
  const usual = teaPurchaseQuote(item);
  if (!usual) return null;
  const part = openingPart(item, item.stock_g, usual.grams);
  const quote = part && teaPurchaseQuote(item, part.grams);
  return quote ? { ...quote, words: `${part.label}, ${pieceWeightWords(item, part.grams, 'g')}` } : { ...usual, words: `${usual.grams}g` };
}

/**
 * What an amount of a tea costs at a given rate a gram, priced exactly as the
 * cart prices it: the shop's curve (one handling amount spread over the
 * weight, none on whole pieces), rounded up to the whole dollar. An invoice
 * line reads it with the seller's own rate, so an invoice and the shop agree.
 * A rate of zero is a gift and costs nothing.
 */
export function teaAmountTotalUsd(item: InventoryItem, pricePerGram: number, grams: number): number {
  if (pricePerGram === 0 || grams <= 0) return 0;
  const sellUnit = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits);
  const wholePiece = sellUnit ?? wholePieceOf(item.form, item.pieceWeightG);
  return Math.ceil(quoteGrams(pricePerGram, grams, { wholePieceGrams: wholePiece?.grams }).totalUsd);
}
