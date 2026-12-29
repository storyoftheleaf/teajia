import { describe, expect, it } from 'vitest';
import groups from '../../../data/tea-wisdom-source/dancong-names.json';
import threads from '../../../data/tea-wisdom-source/dancong-threads.json';
import mountain from '../../../data/tea-wisdom-source/phoenix-mountain.json';
import stories from '../../../data/tea-wisdom-source/dancong-stories.json';
import baicha from '../../../data/tea-wisdom-source/baicha-stories.json';
import minnan from '../../../data/tea-wisdom-source/minnan-stories.json';
import taiwan from '../../../data/tea-wisdom-source/taiwan-stories.json';
import yancha from '../../../data/tea-wisdom-source/yancha-stories.json';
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

  it('ties only trees that are told, each thread joining at least two, and places only trees with a height', () => {
    const told = [...stories.common, ...stories.rarer] as Array<Name & { teaser?: string; metres?: number }>;
    const known = new Map(told.map(entry => [entry.name, entry]));
    for (const thread of threads) {
      const names = Object.keys(thread.names);
      expect(names.length, thread.name).toBeGreaterThan(1);
      expect(names.filter(name => !known.has(name)), thread.name).toEqual([]);
    }
    expect(told.filter(entry => !entry.teaser).map(entry => entry.name)).toEqual([]);
    expect(Object.keys(mountain.trees).filter(name => !known.get(name)?.metres)).toEqual([]);
  });

  it('gives each Dancong fact a label and words', () => {
    const told: Array<Name & { facts?: string[][] }> = [...stories.common, ...stories.rarer];
    for (const entry of told) {
      for (const fact of entry.facts ?? []) {
        expect(fact.length, entry.name).toBe(2);
        expect(fact.every(part => part.trim().length > 0 && !part.includes('\u2014')), entry.name).toBe(true);
      }
    }
  });

  it('opens each rock tea, white tea and oolong bush with its leaf, then its story', () => {
    interface Told extends Name { leaf?: string; story: string; source: string }
    const told: Told[] = [yancha, baicha, minnan, taiwan].flatMap(list => [...list.common, ...list.rarer] as Told[]);
    expect(new Set(told.map(entry => entry.native)).size).toBe(told.length);
    for (const entry of told) {
      expect(entry.leaf?.length, entry.name).toBeGreaterThan(40);
      expect(entry.story.length, entry.name).toBeGreaterThan(40);
      expect(entry.source, entry.name).toBeTruthy();
      expect(`${entry.leaf} ${entry.story}`, entry.name).not.toContain('\u2014');
      if (entry.plant) expect(findCultivarById(entry.plant), entry.name).toBeTruthy();
    }
  });

  it('gives each rock tea, white tea and oolong bush a line of its own, and ties only bushes on the same page', () => {
    interface Entry extends Name { teaser?: string }
    const pages: Array<{ entries: Entry[]; threads: Array<{ name: string; why: string; names: object }> }> = [
      { entries: baicha.common, threads: baicha.threads },
      ...[yancha, minnan, taiwan].map(list => ({ entries: [...list.common, ...list.rarer] as Entry[], threads: list.threads })),
    ];
    for (const { entries, threads: ties } of pages) {
      expect(entries.filter(entry => !entry.teaser).map(entry => entry.name)).toEqual([]);
      const known = new Set(entries.map(entry => entry.name));
      for (const tie of ties) {
        expect(Object.keys(tie.names).length, tie.name).toBeGreaterThan(1);
        expect(Object.keys(tie.names).filter(name => !known.has(name)), tie.name).toEqual([]);
        expect(JSON.stringify(tie), tie.name).not.toContain('\u2014');
      }
    }
  });
});
