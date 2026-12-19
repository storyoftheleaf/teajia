import ids from '../../shared/needsYou/wisdomEntryIds.json';

// Which shop teas already have an approved Tea Wisdom entry, keyed by product
// id. Built by scripts/tea-reference-markdown/build-pages.mjs from
// data/tea-reference/entries/, the same set the Library's Waiting reads.
const WITH_ENTRY: ReadonlySet<string> = new Set(ids);

export function hasWisdomEntry(productId: string): boolean {
  return WITH_ENTRY.has(productId);
}

/** When a tea is added, the answer says its entry is still to write
 *  (Adrian, 2026-12-03: "whenever something gets added, let's prompt to put
 *  the entry in"). Teaware has no entry. */
export function wisdomEntryPrompt(productId: string, type?: string | null) {
  if (hasWisdomEntry(productId) || /teaware/i.test(type ?? '')) return {};
  return {
    wisdom_entry: 'missing',
    wisdom_entry_next: 'This tea has no Tea Wisdom entry yet. Ask whether to write it now with /tea-wisdom: it checks what the tea\'s name needs in the Wisdom Base, writes that first, then composes the entry. If skipped, it waits on Today until written.',
  };
}

/** Refuses putting a tea on the shop before its Tea Wisdom entry is composed (docs/agents/NEW-TEA.md step 5). */
export function publishWithoutEntryRefusal(productId: string, type: string | null, toShop: boolean, ownerSaidSo: boolean) {
  if (!toShop || ownerSaidSo || /teaware/i.test(type ?? '') || hasWisdomEntry(productId)) return null;
  return {
    error: 'no_wisdom_entry',
    note: 'This tea has no composed Tea Wisdom entry, so its page would show a bare description. Write it through the schema first (docs/agents/NEW-TEA.md step 5, /tea-wisdom), ship the entry, then publish. Pass without_entry: true only when Adrian has said in his own words to put it up before its entry.',
  };
}
