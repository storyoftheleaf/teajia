import type { InventoryItem } from '../types';
import { isOldPressedTea } from './oldPressedTea';
import { wholePieceOf } from './teaPricing';
import { isTwoPlaceTea, twoPlaceStock } from './twoPlaceTea';

/** The line an old pressed tea's page carries about its weight, or null for every other tea. */
export function oldPieceLine(item: Pick<InventoryItem, 'id' | 'form' | 'pieceWeightG'> & { stock_g?: number }): string | null {
  if (!isOldPressedTea(item)) return null;
  const piece = wholePieceOf(item.form, item.pieceWeightG);
  if (!piece) return 'Old pressed tea gets a little lighter with age, so its weights are approximate.';
  if (isTwoPlaceTea(item.id)) {
    const noun = piece.label.toLowerCase();
    const { whole, openG } = twoPlaceStock(piece.grams, item.stock_g ?? NaN);
    const open = openG >= Math.floor(piece.grams / 8);
    return [
      whole >= 1 ? `A whole ${noun} is about ${piece.grams} grams and ships from Hong Kong, one to an order.` : `A whole ${noun} is about ${piece.grams} grams.`,
      open ? `${whole >= 1 ? 'One more' : 'One'} is open in Bali, where you can have part of it in person.` : '',
    ].filter(Boolean).join(' ');
  }
  return `A whole ${piece.label.toLowerCase()} is about ${piece.grams} grams, and a half is about ${Math.floor(piece.grams / 2)}.`;
}

/** What opens under that line (the words Adrian read, 2026-12-27). */
export const OLD_PIECE_NOTE = {
  title: 'How we sell old bricks and cakes',
  text: 'We sell old pressed tea by the piece: whole, half, quarter or eighth. If a whole brick is about 240 grams, a half is about 120, a quarter is about 60 and an eighth is about 30. Cakes, tuos and other pressed teas work the same way.\n\nThe weights are approximate because pressed tea gets a little lighter with age. Over the decades some of its water leaves, and small pieces come off the edges. A brick pressed at 250 grams can be about 240 today. That’s natural, and your half is half of the brick as it is now.',
} as const;
