// Names a maker or the shop gave one lot, which no Wisdom page can explain
// because they belong to that tea alone ("Amitabha", "Lotus"). Each carries
// what the name means in Adrian's own words, the source for it. The needs check
// (nameWords.ts) counts the word as explained, and the composer
// (composeInputs.ts) reads the note as part of the tea's record.

interface LotName {
  /** The word as the product name writes it. */
  word: string;
  /** What it means, as a plain fact about this lot. */
  note: string;
  /** Who said so, and when. */
  source: string;
}

const LOT_NAMES = new Map<string, readonly LotName[]>([
  ['3e29dc84-eb0d-4f18-bd71-702b18000b2a', [{
    word: 'Amitabha',
    note: 'The maker named this tea Amitabha after a mantra that was played to the tea.',
    source: 'Adrian, 2026-11-29',
  }]],
  ['dfde3e28-c848-4116-ba2b-ea55590b0f1e', [{
    word: 'Lotus',
    note: 'Lotus is the name the maker gave this Rougui.',
    source: 'Adrian, 2026-11-29',
  }]],
]);

/** The lot's own names, lower-cased, for the needs check. */
export function lotNameWords(productId?: string | null): Set<string> {
  return new Set((productId ? LOT_NAMES.get(productId) ?? [] : []).map(name => name.word.toLowerCase()));
}

/** What the lot's own names mean, as record notes for the composer. */
export function lotNameNotes(productId?: string | null): string[] {
  return (productId ? LOT_NAMES.get(productId) ?? [] : []).map(name => name.note);
}
