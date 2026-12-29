import { describe, expect, it } from 'vitest';
import groups from '../../../data/tea-wisdom-source/dancong-names.json';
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
});
