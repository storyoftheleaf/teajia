import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import file from '../../data/tea-wisdom-source/yixing-clay-stories.json';
import type { ClayStories } from '../pages/wisdom/YixingClayStory';
import { CLAY_PAIRS, FIRST_FIVE, POT_COLORS, POT_FEELS, claySurface, couldBe, museumCard, museumClays, museumFired, museumRock } from './yixingClayGuide';
import { YIXING_CLAYS, YIXING_WHEEL, yixingClayById } from './yixingClays';

const stories = file as unknown as ClayStories;
const onDisk = (path?: string) => Boolean(path) && existsSync(`public${path?.split('?')[0]}`);

describe('The Yixing clay guide', () => {
  it('answers every color and touch with clays that have a page and a picture', () => {
    for (const { id: color, picture } of POT_COLORS) {
      expect(onDisk(picture), color).toBe(true);
      for (const feel of ['', ...POT_FEELS.map(entry => entry.id)]) {
        const found = couldBe(color, feel);
        expect(found.length, `${color} ${feel}`).toBeGreaterThan(1);
        for (const entry of found) {
          expect(yixingClayById(entry.clay), entry.clay).toBeDefined();
          // No fired piece or color we trust was found for this one, so its card carries its name.
          expect(onDisk(entry.picture), `${color} ${entry.clay}`).toBe(entry.clay !== 'dou-bi-ni');
          expect(Boolean(entry.nearness)).toBe(Boolean(feel));
        }
      }
    }
    expect(couldBe('', 'rough')).toEqual([]);
    expect(couldBe('constructor', 'rough')).toEqual([]);
  });

  it('has the pictures it names, and pairs and firsts that exist', () => {
    for (const { clay } of FIRST_FIVE) expect(museumClays(clay).length, clay).toBeGreaterThan(0);
    for (const { a, b } of CLAY_PAIRS) for (const id of [a, b]) expect(onDisk(claySurface(id)), id).toBe(true);
    for (const { clay } of YIXING_WHEEL) expect(onDisk(claySurface(clay)), clay).toBe(true);
    for (const { id } of YIXING_CLAYS) for (const piece of museumClays(id)) {
      expect(onDisk(museumRock(piece.id)) && onDisk(museumFired(piece.id)) && onDisk(museumCard(piece)), `${id} ${piece.id}`).toBe(true);
    }
  });

  it('tells every clay, and ties only clays that exist', () => {
    expect(Object.keys(stories.clays).sort()).toEqual(YIXING_CLAYS.map(clay => clay.id).sort());
    for (const thread of stories.threads) for (const id of Object.keys(thread.names)) expect(yixingClayById(id), id).toBeDefined();
  });
});
