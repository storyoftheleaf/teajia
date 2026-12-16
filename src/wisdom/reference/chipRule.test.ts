import { describe, expect, it } from 'vitest';
import { GENERATED_CLAIMS } from './generatedClaims';
import { GENERATED_ENTRIES } from './generatedEntries';
import { entryOpeners } from './depths';

// Adrian, 2026-12-16: "If it's saying something, it should definitely say
// something... make sure it's adding value." The rule is docs/TEA_LADDERS.md,
// "A chip earns its place"; what a test can hold is the count.
describe('chips under a tea paragraph', () => {
  it('never puts more than two under one paragraph', () => {
    const crowded = Object.entries(GENERATED_ENTRIES).flatMap(([id, entry]) =>
      entryOpeners(entry, GENERATED_CLAIMS).flatMap((openers, index) =>
        openers.length > 2 ? [`${id} paragraph ${index}: ${openers.map(claim => claim.claimId).join(', ')}`] : []));
    expect(crowded).toEqual([]);
  });

  it('never shows ginseng root as medicine on a tea that has only its aroma', () => {
    const ids = Object.values(GENERATED_ENTRIES).flatMap(entry => entryOpeners(entry, GENERATED_CLAIMS).flat().map(claim => claim.claimId));
    expect(ids.filter(id => id.startsWith('shen-xiang:') && /-(tcm|thought|mind)$/.test(id))).toEqual([]);
  });
});
