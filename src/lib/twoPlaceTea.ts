/**
 * Teas kept in two places at once: unbroken cakes in Hong Kong, and one open
 * cake in Bali (Adrian, 2027-01-02: "Full cakes for direct shipment only from
 * Hong Kong... I can ship 1 cake at a time. And then for in person, there is 1
 * in Bali that I'm personally drinking and sampling, so only partial cakes
 * allowed").
 *
 * So a whole cake is ordered by itself, one at a time, and never for delivery
 * in Bali; a part is handed over in Bali and never shipped abroad.
 *
 * The shop keeps one stock number per tea and its places are private, so the
 * page reads the two from that number: every full piece weight is an unbroken
 * cake, and what is left over is the open one. Enter the open cake as what it
 * weighs now, always less than a whole.
 *
 * The cart and the worker's order check both read `twoPlaceOrder`, so the page
 * never offers what the order would refuse.
 */
const TWO_PLACE_TEAS: ReadonlySet<string> = new Set([
  '3c4b0a11-12a4-4536-a1e0-9279253e686c', // Long Yuan Hao, Nannuo Mountain Ripe Cake, 2005
]);

export const isTwoPlaceTea = (id: string): boolean => TWO_PLACE_TEAS.has(id);

/** Where each amount comes from, as the amount list and the cart say it. */
export const WHOLE_FROM = 'ships from Hong Kong';
export const PART_FROM = 'in person in Bali';

/** Unbroken cakes, and the grams left of the open one. */
export function twoPlaceStock(pieceGrams: number, stockG: number): { whole: number; openG: number } {
  if (!Number.isFinite(stockG)) return { whole: Infinity, openG: Infinity };
  const whole = Math.max(0, Math.floor(stockG / pieceGrams));
  return { whole, openG: Math.max(0, stockG - whole * pieceGrams) };
}

/** The parts of the open cake that are sold: half, quarter, eighth. */
const isPart = (packGrams: number, pieceGrams: number): boolean => [2, 4, 8].some(parts => Math.floor(pieceGrams / parts) === packGrams);

export interface TwoPlaceLine {
  id: string;
  packGrams: number;
  packs: number;
  /** What one cake weighs now. */
  pieceGrams?: number | null;
  /** What the shop has now, when the caller knows it. */
  stockG?: number | null;
}

export interface TwoPlaceOrder {
  /** Where the order can go: abroad by shipping, or handed over in Bali. Null when it holds no such tea. */
  goes: 'ships' | 'bali' | null;
  /** Why it cannot be ordered as it stands, in words for the buyer. */
  problem: string | null;
}

export function twoPlaceOrder(lines: readonly TwoPlaceLine[]): TwoPlaceOrder {
  const ours = lines.filter(line => isTwoPlaceTea(line.id));
  if (!ours.length) return { goes: null, problem: null };
  const pieceGrams = ours[0].pieceGrams;
  if (!pieceGrams) return { goes: null, problem: 'This cake is not ready to order yet.' };
  // By the size of the pack, never the line's total: two halves are not a whole cake.
  const whole = ours.filter(line => line.packGrams === pieceGrams);
  if (ours.some(line => line.packGrams !== pieceGrams && !isPart(line.packGrams, pieceGrams))) {
    return { goes: null, problem: 'Choose a whole cake, or a half, a quarter or an eighth of one.' };
  }
  const stockG = ours[0].stockG;
  const left = stockG == null ? null : twoPlaceStock(pieceGrams, stockG);
  if (whole.length) {
    return {
      goes: 'ships',
      problem: whole.length > 1 || whole[0].packs !== 1 ? 'Whole cakes ship from Hong Kong one at a time. Please order one.'
        : lines.length > 1 ? 'The whole cake ships from Hong Kong on its own. Please order it by itself.'
          : left && left.whole < 1 ? 'There is no whole cake left.' : null,
    };
  }
  const open = left ? Math.floor(left.openG) : Infinity;
  const asked = ours.reduce((sum, line) => sum + line.packGrams * line.packs, 0);
  return {
    goes: 'bali',
    problem: asked <= open ? null : open < 1 ? 'The open cake in Bali is finished.'
      : `About ${open} g of the open cake is left in Bali. Choose a smaller part.`,
  };
}
