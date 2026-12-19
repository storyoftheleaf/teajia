// Names a maker or the shop gave one lot, which no Wisdom page can explain
// because they belong to that tea alone ("Amitabha", "Lotus"). Each carries
// what the name means in Adrian's own words, the source for it. The needs check
// (nameWords.ts) counts the word as explained, and the composer
// (composeInputs.ts) reads the note as part of the tea's record.
// A word with no note is one that neither research nor Adrian could explain:
// the entry leaves it out rather than guess (Adrian, 2026-11-30: "If you don't
// know them and you can't find them and I don't know them, then let me know").

interface LotName {
  /** The word as the product name writes it. */
  word: string;
  /** What it means, as a plain fact about this lot. None when nobody knows. */
  note?: string;
  /** Who said so, and when. */
  source: string;
}

const LOT_NAMES = new Map<string, readonly LotName[]>([
  ['3e29dc84-eb0d-4f18-bd71-702b18000b2a', [{
    word: 'Amitabha',
    note: 'This tea is named Amitabha after a mantra that was played to it.',
    source: 'Adrian, 2026-11-29',
  }]],
  ['dfde3e28-c848-4116-ba2b-ea55590b0f1e', [{
    word: 'Lotus',
    note: 'Lotus is the name the maker gave this Rougui.',
    source: 'Adrian, 2026-11-29',
  }]],
  ['7400ece7-a8ed-4328-b462-ac18178b9dfa', [{
    word: 'Bamboo Leaf',
    note: 'This tea is a Liu Bao, and Bamboo Leaf in the name is how it is wrapped: in bamboo leaf.',
    source: 'Adrian, 2026-11-30',
  }]],
  ['b2057039-6c27-4ebf-8385-930bb15cdb4f', [{
    word: 'Millennial',
    note: 'Millennial in the name follows the Chinese name, which puts the trees at a thousand years old; that is the seller\u2019s own description of the trees.',
    source: 'The tea\u2019s Chinese name, 2026-11-30',
  }]],
  ['0382d7c6-d084-4940-af85-f336d6911131', [{ word: 'Qing Mao', source: 'Not found in research; Adrian does not know, 2026-11-30' }]],
  ['e62c0616-4f3a-415c-8b82-03316a6cfb08', [{ word: 'Qing Mao', source: 'Not found in research; Adrian does not know, 2026-11-30' }]],
  ['2086d7ce-1a33-4230-977d-1f3f9880f09e', [
    { word: 'Chu', source: 'Not found in research; Adrian does not know, 2026-11-30' },
    {
      word: 'Thousand-Year',
      note: 'Thousand-Year in the name follows the Chinese name; it is the seller\u2019s own description, not a measured age.',
      source: 'The tea\u2019s Chinese name, 2026-11-30',
    },
  ]],
  ['41aaf817-d053-4b97-a911-3a4bc9ad45b5', [{
    word: 'Wulongshan',
    note: 'Wulongshan in the name is the mountain this tea comes from.',
    source: 'Adrian (TODO intake, before 2026-12-03); no published source found for a Yunnan Wulongshan, 2026-12-03',
  }]],
  ['4643e7ef-c25c-4941-aea4-a85ef4e66c44', [{
    word: 'Tuan Cha',
    note: 'Tuan Cha means round pressed tea; this one is a flat 100 g puck with no hollow.',
    source: 'Adrian, 2026-12-03 ("This is a puck shape", 100 g, "no hole")',
  }]],
  ['ebdcf8c9-57e9-4e4b-bab0-683f1776792f', [{ word: 'Sheng Cha Essence', source: 'Not found in research; Adrian does not know, 2026-11-30' }]],
  ['2d489d83-99ce-4a0d-ad45-ddb4bf0430e5', [{
    word: 'Golden Nectar',
    note: 'This tea is Meizhan, the Fujian cultivar known above all as a Wuyi rock tea bush, taken to Taiwan and grown there; the Taiwan growers rolled it and made it as a tea of its own, not as rock tea.',
    source: 'Adrian, 2026-12-16',
  }]],
  ['7871ff39-1980-4edc-b5cb-edebf5a62232', [{
    word: 'Golden Nectar',
    note: 'This tea is Meizhan, the Fujian cultivar known above all as a Wuyi rock tea bush, taken to Taiwan and grown there; the Taiwan growers rolled it and made it as a tea of its own, not as rock tea.',
    source: 'Adrian, 2026-12-16',
  }]],
  ['b05e2498-389d-4663-ba1f-46a0eb4c1b11', [{
    word: '600 Year',
    note: 'The leaf comes from old trees in an area of Lincang where the trees are about 600 years old; it is not from one tree.',
    source: 'Adrian, 2026-12-16',
  }]],
  ['78bdc812-b5da-47fb-88a9-b8d9cb69ad3a', [{
    word: 'Muyun',
    note: 'Muyun (\u6bcd\u97f5) in the name means mother\u2019s charm: yun is the word drinkers use for the character a tea leaves in the mouth after it is swallowed.',
    source: 'Reading of the Chinese name, told to Adrian 2026-12-17',
  }]],
  ['8c24430b-49d5-4c9d-9ea8-2d353057e2b9', [{
    word: 'Ruigong',
    note: 'Ruigong (\u745e\u8d21) in the name means auspicious tribute, after the pu\u2019er Yunnan once sent to the Qing court; jin zhuan (\u91d1\u7816) means gold brick. The tribute word is a name of praise, not a record of where this brick went.',
    source: 'Reading of the Chinese name, told to Adrian 2026-12-17',
  }]],
  ['e4531569-2424-48ec-8e24-3bca2550c661', [{
    word: 'Guogai',
    note: 'Guogai (\u9505\u76d6) in the name means pot lid: the cake is pressed thick and domed, like the lid of a wok.',
    source: 'Adrian, 2026-12-17 ("I think one means potlid")',
  }]],
  ['c93e6e5a-cd4a-40a4-97e9-15fba5f6e251', [{
    word: 'Dragon',
    note: 'Dragon in the name, \u9f99\u997c (dragon cake), is the dragon written on the cake itself.',
    source: 'Adrian, 2026-12-17 ("Dragon is just what\u2019s written on the cake")',
  }]],
]);

const namesOf = (productId?: string | null) => (productId ? LOT_NAMES.get(productId) ?? [] : []);

/** The lot's own names, lower-cased word by word, for the needs check. */
export function lotNameWords(productId?: string | null): Set<string> {
  return new Set(namesOf(productId).flatMap(name => name.word.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)));
}

/** What the lot's own names mean, as record notes for the composer. */
export function lotNameNotes(productId?: string | null): string[] {
  return namesOf(productId).flatMap(name => (name.note ? [name.note] : []));
}

/** Words in the name nobody could explain, which the entry leaves out. */
export function unknownNameWords(productId?: string | null): string[] {
  return namesOf(productId).filter(name => !name.note).map(name => name.word);
}
