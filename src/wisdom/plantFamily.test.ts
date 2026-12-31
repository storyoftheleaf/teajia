import { describe, expect, it } from 'vitest';
import { CULTIVARS, childrenOf, parentsOf } from './cultivars';
import { HOMES, TIES, buildFamily, greatParents, homeOf, layoutHome, lineOf, tieKey } from './plantFamily';

const family = buildFamily(CULTIVARS);

describe('the family tree of the tea plants', () => {
  it('gives every plant on record a home (a plant from a new place needs its place in plant-families.json)', () => {
    expect(CULTIVARS.filter(plant => !homeOf(plant)).map(plant => plant.id)).toEqual([]);
    HOMES.flatMap(home => home.plants ?? []).forEach(id => expect(CULTIVARS.some(plant => plant.id === id), id).toBe(true));
  });

  it('ties only plants that exist, once each, and never in a circle', () => {
    TIES.forEach(tie => { expect(family.plants.has(tie.child), tie.child).toBe(true); expect(family.plants.has(tie.parent), tie.parent).toBe(true); });
    expect(new Set(TIES.map(tieKey)).size).toBe(TIES.length);
    TIES.forEach(tie => expect(family.generation(tie.child)).toBeGreaterThan(family.generation(tie.parent)));
    expect(family.ties).toHaveLength(TIES.length);
  });

  it('gives a cross two parents, named mother and father together or not at all, and any other tie one', () => {
    for (const id of family.plants.keys()) {
      const ties = family.parents(id);
      const kinds = ties.map(tie => [tie.kind, tie.role].filter(Boolean).join(' ')).sort().join(', ');
      if (ties.some(tie => tie.kind === 'cross')) expect(['cross father, cross mother', 'cross, cross'], id).toContain(kinds);
      else expect(ties.length, id).toBeLessThanOrEqual(1);
    }
  });

  it('holds every parent of every cross on a plant record', () => {
    const missing = CULTIVARS.filter(plant => /\s[x×]\s/.test(plant.parentage ?? '')).flatMap(plant => parentsOf(plant)
      .filter(parent => typeof parent !== 'string' && !lineOf(family, plant.id).plants.has(parent.id))
      .map(parent => `${plant.id} from ${typeof parent === 'string' ? parent : parent.id}`));
    expect(missing).toEqual([]);
    expect(childrenOf(CULTIVARS.find(plant => plant.id === 'jin-xuan')!).map(plant => plant.id)).toContain('chin-hsin');
  });

  it('sets out every plant of every home exactly once', () => {
    const drawn = HOMES.flatMap(home => [...layoutHome(family, home.id).slot.keys()]);
    expect(drawn.slice().sort()).toEqual([...family.plants.keys()].sort());
  });

  it('lets a new plant in by its place alone, and takes a hidden one out with its ties', () => {
    const added = buildFamily([...CULTIVARS, { id: 'new-one', name: 'New One', altNames: [], originCountry: 'China', originRegion: 'Wuyi Mountains, Fujian' }]);
    expect(layoutHome(added, 'wuyi').alone).toContain('new-one');
    const without = buildFamily(CULTIVARS.filter(plant => plant.id !== 'hong-yun'));
    expect(without.plants.has('hong-yun')).toBe(false);
    expect(without.plants.has('kyang')).toBe(false);
    expect(without.ties).toHaveLength(TIES.length - 2);
  });

  it('follows a line both ways, with the other parent of a child beside it', () => {
    const line = lineOf(family, 'jin-xuan');
    expect([...line.plants].sort()).toEqual(['chin-hsin', 'huang-gan', 'jin-xuan', 'qing-xin', 'tai-nong-8', 'ying-zhi']);
    expect([...lineOf(family, 'saemidori').besides]).toEqual(['sakimidori']);
    expect(greatParents(family)[0]).toBe('phoenix-shui-xian');
  });
});
