import type { Product } from '../../../types';
import type { StockPlacesSplit } from '../../../../lib/stockPlacesApi';
import type { SpokenAmount } from '../../../../../shared/spokenCount';
import { clean } from '../../../../../shared/stockSplit';
import { isTeaware, needsCount, onHand } from '../phone/groupStock';
import { isCurateRow } from '../sampleRows';
import { teaPlace } from '../TeaPlace';

// The shelf walk (Adrian, 2026-12-24): one pass along the shelves, saying how
// much there is of each tea and photographing it in the same go. This decides
// what is on the walk and what a spoken count comes to; ShelfWalkView draws it.

export const SHELF_WALK_PATH = '/admin/stock/walk';

export type WalkPart = 'teas' | 'wares' | 'chest' | 'photos';

/** Nobody has said how much there is: the same question Waiting asks (shared/needsYou/teaPath.ts). */
export function hasNoAmount(product: Product): boolean {
  return product.status !== 'Archived' && product.status !== 'Sold Out' && onHand(product) === 0 && !product.stockVerifiedAt;
}

export function hasNoPhoto(product: Product): boolean {
  return !product.imageUrl?.trim();
}

/** Which part of the walk a tea belongs to, or null when nothing is asked of it. */
export function walkPart(product: Product): WalkPart | null {
  const place = teaPlace(product);
  // An offer of someone's private tea is counted on the holding behind it, never here.
  if (isCurateRow(product.id) || product.personalOfferSourceId || place === 'sample' || product.status === 'Archived') return null;
  if (hasNoAmount(product) || needsCount(product)) return place === 'private' ? 'chest' : isTeaware(product) ? 'wares' : 'teas';
  // Counted already, only its picture is missing. His own cabinet needs none.
  return place !== 'private' && onHand(product) > 0 && hasNoPhoto(product) ? 'photos' : null;
}

export interface CountPlan { total: number; amounts: Array<{ place_id: string; amount: number }>; says: string }

/**
 * What a spoken count makes of a tea. An amount with no place was counted
 * where he stands (`hereId`). A place he did not name keeps what it held;
 * stock nobody had placed was a guess, and the count replaces it.
 */
export function planCount(split: Pick<StockPlacesSplit, 'places'>, amounts: readonly SpokenAmount[], hereId: string | null, unit: 'g' | 'unit'): CountPlan {
  const say = (amount: number) => (unit === 'g' ? `${amount.toLocaleString('en-US')} g` : `${amount} ${amount === 1 ? 'piece' : 'pieces'}`);
  if (split.places.length === 0) {
    const total = clean(amounts.reduce((sum, one) => sum + one.amount, 0));
    return { total, amounts: [], says: say(total) };
  }
  const here = split.places.some(place => place.id === hereId) ? hereId! : split.places[0].id;
  const counted = new Map<string, number>();
  for (const one of amounts) counted.set(one.placeId ?? here, clean((counted.get(one.placeId ?? here) ?? 0) + one.amount));
  const after = split.places.map(place => ({ place_id: place.id, name: place.name, amount: counted.get(place.id) ?? place.amount, counted: counted.has(place.id) }));
  const total = clean(after.reduce((sum, place) => sum + place.amount, 0));
  const lines = after.filter(place => place.counted || place.amount > 0).map(place => `${say(place.amount)} at ${place.name}`);
  return {
    total, amounts: after.map(({ place_id, amount }) => ({ place_id, amount })),
    says: lines.length > 1 ? `${lines.join(', ')}. ${say(total)} in all` : lines[0],
  };
}
