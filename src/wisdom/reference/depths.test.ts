import { describe, expect, it } from 'vitest';
import type { PublicClaim } from './claims';
import { deeperFor, depthBase, depthOf, isExtraDepth, openOnLoad } from './depths';

const claim = (claimId: string, text = 'Some words here.'): PublicClaim => {
  const [pageId, sectionKey] = claimId.split(':');
  return {
    claimId, pageId, sectionKey, label: sectionKey, axis: 'type', basis: 'sourced', listingEligible: true,
    appliesWhen: {}, terms: [], rev: 1, scope: '', text, sourceIds: ['s'], reviewState: 'approved',
  } as PublicClaim;
};

describe('depths', () => {
  it('reads the depth from the section key', () => {
    expect(depthOf('rice-scent-why')).toBe('why');
    expect(depthOf('mi-lan-xiang-line')).toBe('line');
    expect(depthOf('why-valued')).toBe('paragraph');
    expect(depthBase('rice-scent-why')).toBe('rice-scent');
    expect(isExtraDepth('rice-scent')).toBe(false);
  });

  it('opens the full paragraph and its why under a marked term', () => {
    const claims = [claim('shou:rice-scent'), claim('shou:rice-scent-why'), claim('shou:rice-scent-line')];
    expect(deeperFor('shou:rice-scent-line', claims).map(c => c.claimId)).toEqual(['shou:rice-scent', 'shou:rice-scent-why']);
    expect(deeperFor('shou:rice-scent', claims).map(c => c.claimId)).toEqual(['shou:rice-scent', 'shou:rice-scent-why']);
    expect(deeperFor('shou:missing', claims)).toEqual([]);
  });

  it('opens whys by itself until the page is long enough, never past the ceiling', () => {
    const openers = [
      { id: 'a', depth: 'paragraph' as const, words: 60 },
      { id: 'b', depth: 'why' as const, words: 120 },
      { id: 'c', depth: 'why' as const, words: 200 },
      { id: 'd', depth: 'why' as const, words: 50 },
    ];
    expect([...openOnLoad(150, openers)]).toEqual(['b', 'd']);
    expect([...openOnLoad(320, openers)]).toEqual([]);
  });
});
