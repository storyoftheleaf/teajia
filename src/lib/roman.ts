const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** A tea's place on a tasting table, from 0: I to XII, then plain numbers. */
export function romanShort(i: number): string {
  return ROMAN[i] ?? String(i + 1);
}
