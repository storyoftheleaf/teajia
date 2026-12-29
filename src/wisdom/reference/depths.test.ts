import { describe, expect, it } from 'vitest';
import type { PublicClaim } from './claims';
import { deeperFor, depthBase, depthOf, isExtraDepth, repeatsParagraph, chipKindOf, chipRank } from './depths';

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
    expect(chipKindOf('nanyang-trade-mind')).toBe('mind');
    expect(chipKindOf('making-history')).toBe('history');
    expect(chipKindOf('making')).toBeNull();
    expect(chipRank('making')).toBe(0);
    expect(chipRank('making-why')).toBe(0);
    expect(chipRank('making-thought')).toBe(4);
  });

  it('opens the full paragraph and its why under a marked term', () => {
    const claims = [claim('shou:rice-scent'), claim('shou:rice-scent-why'), claim('shou:rice-scent-line')];
    expect(deeperFor('shou:rice-scent-line', claims).map(c => c.claimId)).toEqual(['shou:rice-scent', 'shou:rice-scent-why']);
    expect(deeperFor('shou:rice-scent', claims).map(c => c.claimId)).toEqual(['shou:rice-scent', 'shou:rice-scent-why']);
    expect(deeperFor('shou:missing', claims)).toEqual([]);
  });

  it('adds each chip kind after the paragraph, in order: science, Chinese medicine, history, mind, thought', () => {
    const claims = ['thought', 'mind', 'tcm', 'history', 'why'].map(kind => claim(`dancong:aged-${kind}`)).concat(claim('dancong:aged'));
    expect(deeperFor('dancong:aged', claims).map(c => c.claimId))
      .toEqual(['dancong:aged', 'dancong:aged-why', 'dancong:aged-tcm', 'dancong:aged-history', 'dancong:aged-mind', 'dancong:aged-thought']);
  });
});

describe('a one-line version on its own page', () => {
  it('is left out only where its full paragraph stands beside it', () => {
    const sections = [{ key: 'old-trees' }, { key: 'old-trees-line' }, { key: 'the-line' }];
    expect(sections.filter(({ key }) => !repeatsParagraph(key, sections)).map(({ key }) => key)).toEqual(['old-trees', 'the-line']);
  });
});
