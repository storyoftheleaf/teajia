import { beforeAll, describe, expect, it } from 'vitest';
import { loadBushStories, loadWisdomIndex } from './wisdomSearchData';
import { searchWisdom, stem, type WisdomIndex } from './wisdomSearch';
import { searchHoldings } from '../../pages/wisdom/wisdomShared';
import { SAY_IT } from '../../pages/wisdom/WisdomSearch';
import { hiddenFrom } from '../../pages/wisdom/publicIndexVisibility';
import { COVER_STORY, MORE_STORIES } from '../../pages/wisdom/wisdomCover';

let index: WisdomIndex;
beforeAll(async () => { index = await loadWisdomIndex(); });
const find = (query: string) => searchWisdom(query, index, searchHoldings(query, 9999));
const teas = (query: string) => find(query).find(found => found.group === 'teas')?.hits.map(hit => hit.name) ?? [];
const litWords = (query: string) => find(query)[0].hits[0].words?.filter(piece => piece.lit).map(piece => piece.text);

describe('searching Tea Wisdom the way people talk', () => {
  it.each(SAY_IT)('$say finds $name first', ({ say, name, native }) => {
    const [first] = find(say);
    expect(first.group).toBe('teas');
    expect(first.hits[0]).toMatchObject({ name, chineseName: native });
  });

  it('knows a word by its relatives, and lights it in the sentence that says it', () => {
    expect(new Set(['smoky', 'smoke', 'smoked', 'smokiness'].map(stem)).size).toBe(1);
    expect(stem('floral')).toBe(stem('flowers'));
    expect(stem('smokeless')).not.toBe(stem('smoke'));
    expect(teas('smoky')).toEqual(expect.arrayContaining(['Keemun', 'Anhua dark tea', 'Liu Bao']));
    expect(litWords('smoky')).toEqual(['smoked']);
    expect(teas('a tea that tastes like honey')[0]).toBe('Mi Lan Xiang');
  });

  it('still opens on the thing a name belongs to', () => {
    expect(find('Fujian')[0]).toMatchObject({ group: 'places', hits: [expect.objectContaining({ name: 'Fujian' }), ...find('Fujian')[0].hits.slice(1)] });
    expect(find('大红袍')[0].hits[0].name).toBe('Da Hong Pao');
    expect(find('gongfu')[0].hits[0].href).toBe('/wisdom/glossary?term=gongfu');
  });

  it('forgives a slip in a name, and says nothing for nonsense', () => {
    expect(teas('lapsong')[0]).toBe('Lapsang Souchong');
    expect(teas('dahongpao')[0]).toBe('Da Hong Pao');
    expect(find('qqzzx')).toEqual([]);
    expect(find('z'.repeat(85))).toEqual([]);
    expect(find('  ')).toEqual([]);
  });

  it('never finds a hidden page, nor the story of a hidden plant', () => {
    const states = [{ node_type: 'cultivar' as const, node_id: 'rou-gui', public_state: 'hidden' as const, is_public: false }];
    const hrefs = searchWisdom('rou gui', index, searchHoldings('rou gui', 9999, states), hiddenFrom(states)).flatMap(found => found.hits.map(hit => hit.href));
    expect(hrefs.length).toBeGreaterThan(0);
    expect(hrefs).not.toContain('/wisdom/cultivar/rou-gui');
    expect(hrefs).not.toContain('/wisdom/type/yancha?name=rou-gui');
  });

  it('answers each page once', () => {
    for (const query of ['7572', 'smoky', 'Menghai']) {
      const hits = find(query).flatMap(found => (found.group === 'words' ? [] : found.hits.map(hit => hit.href)));
      expect(new Set(hits).size).toBe(hits.length);
    }
  });
});

it('the front page tells its stories in the story files\' own words', async () => {
  const stories = await loadBushStories();
  for (const { type, name, native, meaning, teaser } of [COVER_STORY, ...MORE_STORIES]) {
    const told = stories.find(story => story.typeId === type && story.name === name);
    expect({ native: told?.native, meaning: told?.meaning, teaser: told?.teaser?.replace(/'/g, '’') }).toEqual({ native, meaning, teaser });
  }
});
