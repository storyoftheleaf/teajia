import { describe, expect, it } from 'vitest';
import { GENERATED_TEA_REFERENCE_REGISTRY } from './reference/generatedPages';
import './reference/wisdomDataEager';
import { childrenOf, findCultivarById, matchCultivar, parentsOf } from './cultivars';

const named = (entries: Array<{ name: string } | string>) => entries.map(entry => typeof entry === 'string' ? entry : entry.name);

describe('matchCultivar', () => {
  it('resolves a plant from the tea name written around it', () => {
    expect(matchCultivar('2019 Rou Gui Yancha')).toMatchObject({ name: 'Rou Gui' });
    expect(matchCultivar('house blend', '肉桂')).toMatchObject({ name: 'Rou Gui' });
  });

  it('returns nothing rather than a wrong plant', () => {
    expect(matchCultivar('Unlabelled bag from the market')).toBeNull();
    expect(matchCultivar('')).toBeNull();
  });

  it('will not match an alias that cuts a breeding code in half', () => {
    // "TRES-2022" contains the alias "TRES #20". Resolving it named a
    // different plant as Cui Yu's parent.
    expect(matchCultivar('TRES-2022')).toBeNull();
  });
});

describe('parentsOf', () => {
  it('splits only on a cross operator standing alone', () => {
    // The x inside "Jin Xuan" and "Qing Xin" used to split these apart.
    const chinHsin = findCultivarById('chin-hsin');
    expect(chinHsin?.parentage).toContain('Jin Xuan');
    expect(named(parentsOf(chinHsin!))).toEqual(['Jin Xuan', 'Qing Xin']);
  });

  it('keeps a parent we do not hold as plain text', () => {
    const jinXuan = findCultivarById('jin-xuan');
    expect(named(parentsOf(jinXuan!))).toEqual(['Tai Nong 8', 'Ying Zhi Hong Xin']);
  });

  it('reads a cross of two breeding numbers, and one written inside parentheses', () => {
    const baiWen = findCultivarById('bai-wen');
    expect(named(parentsOf(baiWen!))).toEqual(['Tainung #355', 'Tainung #1958']);
    expect(named(parentsOf({ id: 'x', name: 'X', altNames: [], parentage: '(Qing Xin Da Mao x TRES-1407)' }))).toEqual(['Qing Xin Da Mao', 'TRES-1407']);
  });

  it('has no parents when none were recorded', () => {
    expect(parentsOf({ id: 'x', name: 'X', altNames: [] })).toEqual([]);
  });

  it('does not turn descriptive parentage language into a false cultivar link', () => {
    expect(parentsOf({ id: 'x', name: 'X', altNames: [], parentage: 'Selected from the Wuyi heirloom population' })).toEqual([]);
  });
});

describe('researched plant pages', () => {
  const pages = GENERATED_TEA_REFERENCE_REGISTRY.pages.filter(page => (page.kind as string) === 'cultivar');

  it('each stand on a plant record of the same id, so /wisdom/cultivar/:id opens them', () => {
    expect(pages.length).toBeGreaterThan(30);
    expect(pages.filter(page => !findCultivarById(page.id)).map(page => page.id)).toEqual([]);
  });

  it('are found from the plant\'s own name', () => {
    // A name under five letters is never matched inside a tea's name: a wrong lineage is worse than a blank one.
    const tooShort = ['goko', 'sofu', 'wu-yi'];
    expect(pages.filter(page => !tooShort.includes(page.id)).filter(page => matchCultivar(findCultivarById(page.id)!.name)?.id !== page.id).map(page => page.id)).toEqual([]);
  });
});

describe('childrenOf', () => {
  it('finds plants that name this one as a parent', () => {
    const jinXuan = findCultivarById('jin-xuan');
    expect(named(childrenOf(jinXuan!)).length).toBeGreaterThan(0);
    expect(named(childrenOf(jinXuan!))).not.toContain('Jin Xuan');
  });
});
