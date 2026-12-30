import { describe, expect, it } from 'vitest';
import './wisdomDataEager';
import { YIXING_CLAY_WORDS } from '../yixingClayWords';
import { yixingClayById } from '../yixingClays';
import { CLAY_FOR_TEA, endings, FROM_OUTSIDE } from './nextStory';
import { GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_PAGES } from './wisdomData';
import { wisdomPageHref } from './pageHref';

const next = (id: string) => endings().get(id)?.next[0]?.id;

describe('where a Wisdom page leads when it ends', () => {
  it('gives every page a next story and three more, never itself or one twice', () => {
    const written = new Set(GENERATED_CLAIMS.map(claim => claim.pageId));
    for (const page of GENERATED_TEA_REFERENCE_PAGES) {
      if (!written.has(page.id) || !wisdomPageHref(page.id, page.kind)) continue;
      const ending = endings().get(page.id)!;
      const shown = [ending.next[0]?.id, ...ending.more.slice(0, 3).map(door => door.id)];
      expect(shown.filter(Boolean), page.id).toHaveLength(4);
      expect(new Set([page.id, ...shown]).size, page.id).toBe(5);
    }
  });

  it('goes on from Da Hong Pao to the bush shown in its place', () => {
    expect(next('da-hong-pao')).toBe('qi-dan');
    expect(endings().get('da-hong-pao')!.clay).toEqual({ id: 'zhu-ni', tea: 'yancha' });
  });

  it('never sends a reader straight back', () => {
    for (const id of endings().keys()) expect(next(next(id)!), id).not.toBe(id);
  });

  it('walks a long way before it meets a story again', () => {
    const walk = ['zong-suo-xie'];
    for (let at = next(walk[0])!; !walk.includes(at); at = next(at)!) walk.push(at);
    expect(walk.length).toBeGreaterThan(30);
  });

  it('quotes the page it opens word for word', () => {
    for (const [id, line] of Object.entries(FROM_OUTSIDE)) expect(GENERATED_CLAIMS.some(claim => claim.pageId === id && claim.text.includes(line)), id).toBe(true);
  });

  it('pairs a tea with a clay only as the clay pages do', () => {
    const word: Record<string, RegExp> = { tieguanyin: /tie guan yin/i, 'tie-guan-yin': /tie guan yin/i, dark: /dark tea/i, shou: /ripe pu/i, dancong: /dancong/i, yancha: /rock tea/i, green: /green/i, white: /white/i, yellow: /yellow/i };
    for (const [tea, clay] of Object.entries(CLAY_FOR_TEA)) {
      expect(YIXING_CLAY_WORDS[clay], clay).toBeDefined();
      expect(yixingClayById(clay)!.teas, tea).toMatch(word[tea]);
    }
    // Japan's teas are not poured in Yixing clay here.
    expect(endings().get('sencha')!.clay).toBeUndefined();
  });
});
