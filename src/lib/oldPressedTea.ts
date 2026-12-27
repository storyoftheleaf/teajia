import type { InventoryItem } from '../types';
import { TEA_PRICING, wholePieceOf } from './teaPricing';

/**
 * Really old pressed tea sells as part of its piece: whole, half, quarter or
 * eighth, by the piece as it weighs now (Adrian, 2026-12-27: "It's based on fractions
 * of a full cake... If the original brick is weighing 240 and you order a whole
 * brick, you're getting 240. If you order a half brick, you get 120").
 *
 * Its weights are always said as approximate, because an old piece gets a
 * little lighter with age ("we can have the approximate weight, but we won't
 * tell the exact weight for these things to keep them consistent").
 *
 * This file is the one home for which teas those are and for every word said
 * about it. A piece's weight stays where every tea keeps it, on the tea itself
 * (`pieceWeightG`): until someone enters it the tea has its note and no
 * portions, and the moment it is entered the portions, the amounts and the
 * line on its page all follow from it.
 */
export const OLD_PRESSED_TEAS: ReadonlySet<string> = new Set([
  '262a3bcf-51b7-4e50-bac0-2f003e2d93c8', // Aged Ripe Pu'er Brick, 1990s
  '28436463-2272-4f68-83e1-b6d86f798be2', // Smooth Aged Ripe Pu'er Brick, 1990
  '4f910dce-bd4c-4a7c-b030-d391ee2f6707', // 90s Xiaguan Brick
  'db223b1a-50c2-4eb0-bc82-f6903770be7b', // Ya'an Kang Brick, 1980
  'e4531569-2424-48ec-8e24-3bca2550c661', // Aged Guogai Bing, 1980s
  'b56b1acc-7542-44e6-9f64-35e99ae91eef', // Renewal, 1976
  '5abd5736-76bc-4522-a3aa-6ff863888aa2', // Contemplation, 1980
  '7c89fdac-12f2-4858-88f7-28b8e1bf9bb6', // White Needle Golden Lotus, 1980
  '1db0a71d-7259-4333-a5b3-985dbe546eb7', // Yi-Wu Melody, 1980s
  'd139d5b8-87df-44fe-b848-619eef96c8c7', // Purple Leaf, 1980
  'd7e54fa3-7518-4400-8e6d-a5dee9f29b4f', // Stillness Song, 1980
  '2a818fa4-8a3c-4dd2-baa3-f04795b0fc18', // Softly, 1980
  '27eb4e34-0490-4b5c-be7d-917709ddef8d', // Hidden Treasure, 1990
  '65c7d8cb-7823-43f0-9d86-9fa5822e5c58', // Blue Seal Green Label, 1990
  '88774ca9-5550-4abc-9d50-a60d71775b40', // Yellow Label Tie Bing, 1997
  '477098ab-4de2-40b6-be44-9b33cc72d0ee', // Red Mark Cake, 1998
  '5a356849-7aa1-469e-b36e-07806d92c9ef', // 7572 Menghai, 1999
  '15a8c483-c2d4-4192-9977-0273a3d538d8', // Tuo Cha, 1980
  'cf2eda17-a788-4f83-8800-37fcd8adb818', // Menghai Jia Ji Tuo, 1998
]);

type PressedTea = Pick<InventoryItem, 'id' | 'form' | 'pieceWeightG'>;

export const isOldPressedTea = (item: Pick<InventoryItem, 'id'>): boolean => OLD_PRESSED_TEAS.has(item.id);

export interface PiecePortion {
  /** "Half", for a narrow place. */
  share: string;
  /** "Half brick". */
  label: string;
  grams: number;
}

const SHARES = [['Eighth', 8], ['Quarter', 4], ['Half', 2], ['Whole', 1]] as const;

/** The parts of an old piece the shop has, smallest first, from what one piece weighs. */
export function portionsOf(id: string, pieceGrams: number | undefined, stockG = Infinity, noun = 'piece'): PiecePortion[] {
  if (!OLD_PRESSED_TEAS.has(id) || !pieceGrams) return [];
  const smallest = Math.min(...TEA_PRICING.sizesG);
  return SHARES.map(([share, parts]) => ({ share, label: `${share} ${noun}`, grams: Math.round(pieceGrams / parts) }))
    .filter(({ grams }) => grams >= smallest && grams <= stockG);
}

/**
 * The amounts an old pressed tea sells in, smallest first, in place of the
 * shop's gram sizes and with no price a gram (Adrian, 2026-12-27: "it's not
 * price per gram on the cakes, but price per half cake, quarter cake, or eighth
 * of a cake"). Empty for every other tea, and until the piece's weight is on it.
 */
export function piecePortions(item: PressedTea, stockG?: number): PiecePortion[] {
  const piece = wholePieceOf(item.form, item.pieceWeightG);
  return piece ? portionsOf(item.id, piece.grams, stockG, piece.label.toLowerCase()) : [];
}

/** The portion nearest to a weight the shop would otherwise open on. */
export function nearestPortion(portions: readonly PiecePortion[], grams: number): PiecePortion | undefined {
  return portions.length ? portions.reduce((best, next) => (Math.abs(next.grams - grams) < Math.abs(best.grams - grams) ? next : best)) : undefined;
}

/** "about 240 g" for an old piece, "357 g" for any other: how a piece's weight is said wherever it shows. */
export function pieceWeightWords(item: Pick<InventoryItem, 'id'>, grams: number, unit = ' g'): string {
  return `${isOldPressedTea(item) ? 'about ' : ''}${grams}${unit}`;
}

/** The line an old pressed tea's page carries about its weight, or null for every other tea. */
export function oldPieceLine(item: PressedTea): string | null {
  if (!isOldPressedTea(item)) return null;
  const piece = wholePieceOf(item.form, item.pieceWeightG);
  if (!piece) return 'Old pressed tea gets a little lighter with age, so its weights are approximate.';
  return `A whole ${piece.label.toLowerCase()} is about ${piece.grams} grams, and a half is about ${Math.round(piece.grams / 2)}.`;
}

/** What opens under that line (the words Adrian read, 2026-12-27). */
export const OLD_PIECE_NOTE = {
  title: 'How we sell old bricks and cakes',
  paragraphs: [
    'We sell old pressed tea by the piece: whole, half, quarter or eighth. If a whole brick is about 240 grams, a half is about 120, a quarter is about 60 and an eighth is about 30. Cakes, tuos and other pressed teas work the same way.',
    'The weights are approximate because pressed tea gets a little lighter with age. Over the decades some of its water leaves, and small pieces come off the edges. A brick pressed at 250 grams can be about 240 today. That’s natural, and your half is half of the brick as it is now.',
  ],
} as const;
