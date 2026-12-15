import { describe, expect, it } from 'vitest';
import type { PublicClaim } from './claims';
import { deeperFor, depthBase, depthOf, isExtraDepth, isStarDepth } from './depths';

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
    expect(depthOf('aged-tcm')).toBe('tcm');
    expect(depthOf('name-thought')).toBe('thought');
    expect(isExtraDepth('name-thought')).toBe(true);
    expect(isStarDepth('tcm')).toBe(true);
    expect(isStarDepth('why')).toBe(false);
  });

  it('opens the full paragraph and its why under a marked term', () => {
    const claims = [claim('shou:rice-scent'), claim('shou:rice-scent-why'), claim('shou:rice-scent-line')];
    expect(deeperFor('shou:rice-scent-line', claims).map(c => c.claimId)).toEqual(['shou:rice-scent', 'shou:rice-scent-why']);
    expect(deeperFor('shou:rice-scent', claims).map(c => c.claimId)).toEqual(['shou:rice-scent', 'shou:rice-scent-why']);
    expect(deeperFor('shou:missing', claims)).toEqual([]);
  });

  it('adds the thought and the Chinese medicine note after the why', () => {
    const claims = [claim('dancong:aged'), claim('dancong:aged-tcm'), claim('dancong:aged-why'), claim('dancong:aged-thought')];
    expect(deeperFor('dancong:aged', claims).map(c => c.claimId))
      .toEqual(['dancong:aged', 'dancong:aged-why', 'dancong:aged-thought', 'dancong:aged-tcm']);
  });
});
