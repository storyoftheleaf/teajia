/** A written name with its accents, spaces and punctuation taken off, so two spellings meet. */
export const matchKey = (value: string): string => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9㐀-鿿]+/g, '');

/**
 * Containment that will not cut a number in half, so 7572 never matches inside
 * 75720. Breeding codes make this real too: "TRES-2022" contains the alias
 * "TRES #20", so a plain `includes` resolved Cui Yu's parent to another plant.
 */
export function containsWholeToken(candidate: string, key: string): boolean {
  const digit = /\d/;
  for (let from = 0; ; from += 1) {
    const at = candidate.indexOf(key, from);
    if (at < 0) return false;
    const before = at > 0 ? candidate[at - 1] : '';
    const after = candidate[at + key.length] ?? '';
    const cuts = (digit.test(key[0]) && digit.test(before)) || (digit.test(key[key.length - 1]) && digit.test(after));
    if (!cuts) return true;
    from = at;
  }
}
