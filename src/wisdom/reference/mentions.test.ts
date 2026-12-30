import { describe, expect, it } from 'vitest';
import './wisdomDataEager';
import { GENERATED_CLAIMS } from './wisdomData';
import { loadBushStories } from './wisdomSearchData';
import { YIXING_CLAY_WORDS } from '../yixingClayWords';
import { clayMention, mentions, namesOf, THREADS, type Piece } from './mentions';

const ids = (pieces: readonly Piece[] = []) => pieces.flatMap(piece => (piece.to ? [piece.to.id] : []));
const all = [...mentions().pieces.entries()];

describe('how the Wisdom pages speak of each other', () => {
  it('keeps every word of every page, only cut where a name opens', () => {
    const text = new Map(GENERATED_CLAIMS.map(claim => [claim.claimId, claim.text]));
    for (const [id, pieces] of all) expect(pieces.map(piece => piece.text).join('')).toBe(text.get(id));
  });

  it('opens another page once, and never the page it is on', () => {
    const page = new Map(GENERATED_CLAIMS.map(claim => [claim.claimId, claim.pageId]));
    const seen = new Map<string, string[]>();
    for (const [id, pieces] of all) seen.set(page.get(id)!, [...(seen.get(page.get(id)!) ?? []), ...ids(pieces)]);
    for (const [id, opened] of seen) {
      expect(opened, id).not.toContain(id);
      expect(new Set(opened).size, id).toBe(opened.length);
    }
  });

  it('leads from a tea to its mountain and its neighbours', () => {
    expect(mentions().names.get('da-hong-pao')).toEqual(expect.arrayContaining(['wuyi-mountains', 'qi-dan', 'bei-dou', 'rou-gui', 'shui-xian']));
  });

  it('knows a name from the start of another one', () => {
    const cut = (text: string) => ids(mentions().cut(text, []));
    expect(cut('A lord named Dao Zhengyan crossed the Taiwan Strait to Pu’er Prefecture.')).toEqual([]);
    expect(cut('West Lake Longjing is a green tea.')).toEqual(['longjing', 'green']);
    expect(cut("Fujian's Rou Gui Xiang")).toEqual(['fujian', 'rou-gui-xiang']);
    expect(cut('Fo shou is a citron, and Longjing 43 a clone.')).toEqual(['long-jing-43']);
  });

  it('opens a clay by its name, and leaves Da Hong Pao to the tea except on the clays\' own pages', () => {
    const teas = YIXING_CLAY_WORDS['zhu-ni'].teas!.map(tea => tea.text);
    expect(mentions().cutAll(teas, [clayMention('zhu-ni'), 'da-hong-pao']).flatMap(ids)).toEqual(expect.arrayContaining(['dancong', 'yancha', 'oolong', 'clay:zi-ni']));
    expect(ids(mentions().cut('Da Hong Pao in a zhuni pot.', []))).toEqual(['da-hong-pao', 'clay:zhu-ni']);
    expect(ids(mentions().cut('Da Hong Pao is a red clay.', ['da-hong-pao']))).toEqual([]);
  });

  it('has a page behind every name that opens the search, told in two places or more', async () => {
    const told = [...GENERATED_CLAIMS.map(claim => [claim.pageId, claim.text]), ...(await loadBushStories()).map(bush => [bush.name, bush.story])];
    for (const name of THREADS) expect(new Set(told.filter(([, text]) => text.includes(name)).map(([place]) => place)).size, name).toBeGreaterThan(1);
  });

  it('never opens a plain word in a sentence', () => {
    expect(namesOf({ id: 'wild', kind: 'leaf_grade', label: 'Wild' })).toEqual([]);
    expect(namesOf({ id: 'mother-tree', kind: 'leaf_grade', label: 'Mother tree' })).toContain('mother tree');
  });
});
