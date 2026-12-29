import { describe, expect, it } from 'vitest';
import groups from '../../../data/tea-wisdom-source/dancong-names.json';
import stories from '../../../data/tea-wisdom-source/dancong-stories.json';
import { findCultivarById } from '../../wisdom';

interface Name { name: string; native?: string; plant?: string }
const lists: Array<{ id: string; names: Name[] }> = groups;
const names = lists.flatMap(group => group.names);

describe('the names of the Dancong bushes', () => {
  it('sends every linked name to a plant that has a record', () => {
    const linked = names.filter(entry => entry.plant);
    expect(linked.length).toBeGreaterThan(0);
    expect(linked.filter(entry => !findCultivarById(entry.plant)).map(entry => entry.name)).toEqual([]);
  });

  it('lists no name twice under one scent', () => {
    for (const group of lists) {
      const keys = group.names.map(entry => entry.native ?? entry.name);
      expect(new Set(keys).size, group.id).toBe(keys.length);
    }
  });

  it('tells each bush once, with its story, where it comes from, and a page that exists', () => {
    const told: Array<Name & { named: string; story: string; source: string }> = [...stories.common, ...stories.rarer];
    expect(new Set(told.map(entry => entry.native)).size).toBe(told.length);
    for (const entry of told) {
      expect(entry.story.length, entry.name).toBeGreaterThan(40);
      expect(entry.source, entry.name).toBeTruthy();
      expect(['scent', 'leaf', 'tree', 'place', 'story'], entry.name).toContain(entry.named);
      if (entry.plant) expect(findCultivarById(entry.plant), entry.name).toBeTruthy();
    }
  });
});
