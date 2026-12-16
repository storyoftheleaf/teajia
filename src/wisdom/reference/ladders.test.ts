import { describe, expect, it } from 'vitest';
import { ladderOfNeed, teaLadders } from './ladders';
import type { WisdomNeed } from './wisdomNeeds';

const need = (kind: WisdomNeed['kind'], label: string, state: WisdomNeed['state'], pageId?: string): WisdomNeed =>
  ({ kind, label, state, why: '', covered: state === 'written', ...(pageId ? { pageId } : {}) });

describe('teaLadders', () => {
  it('puts the aged mother-tree Dancong on its ladders, narrow to broad', () => {
    const result = teaLadders([
      need('style', 'Phoenix Dancong', 'written', 'dancong'),
      need('place', 'Phoenix Mountain', 'written', 'phoenix-mountain'),
      need('name', 'Jilong Kan', 'missing'),
      need('name', 'Mu', 'missing'),
    ], {
      plantWords: ['mu', 'shu'],
      plant: { label: 'Mother tree', source: 'seller' },
      plantAgeYears: 300, plantAgeSource: 'seller',
      mountain: { label: 'Phoenix Mountain', pageId: 'phoenix-mountain', source: 'seller' },
      year: 2006,
    });
    expect(result.ladders.map(ladder => ladder.id)).toEqual(['plant', 'place', 'making', 'time']);
    expect(result.ladders[0].rungs.map(rung => rung.label)).toEqual(['Mother tree', '300 years']);
    // The mountain fact already names the written place page, so it is said once.
    expect(result.ladders[1].rungs).toEqual([{ label: 'Phoenix Mountain', state: 'fact', pageId: 'phoenix-mountain', source: 'seller' }]);
    expect(result.unplaced.map(rung => rung.label)).toEqual(['Jilong Kan']);
    expect(result).toMatchObject({ written: 2, toWrite: 1 });
  });

  it('orders making narrow to broad: process, grade, kind', () => {
    const result = teaLadders([
      need('style', 'Shou', 'written', 'shou'),
      need('grade', 'Palace', 'missing'),
      need('process', 'GABA', 'drafted', 'gaba'),
    ]);
    expect(result.ladders[0].rungs.map(rung => rung.label)).toEqual(['GABA', 'Palace', 'Shou']);
  });

  it('reads gushu and wild as the plant, sticky rice as a flavor', () => {
    expect(ladderOfNeed({ kind: 'grade', pageId: 'gushu' })).toBe('plant');
    expect(ladderOfNeed({ kind: 'grade', pageId: 'sticky-rice' })).toBe('flavor');
    expect(ladderOfNeed({ kind: 'grade', pageId: 'pre-qingming' })).toBe('making');
    expect(ladderOfNeed({ kind: 'producer' })).toBe('story');
    expect(ladderOfNeed({ kind: 'name' })).toBeNull();
  });
});
