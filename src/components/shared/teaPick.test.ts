import { describe, expect, it } from 'vitest';
import { matchesPick, nextStep, pickGroups, pickSteps, quickAmounts, startAmount, type PickTea } from './teaPick';

const tea = (over: Partial<PickTea>): PickTea => ({ id: over.name ?? 'a', name: 'A', type: 'Dark', unit: 'g', left: 950, ...over });
const huang = { key: 'V12', title: 'Huang Wei', code: 'V12' };
const edward = { key: 'V3', title: 'Edward', code: 'V3' };

describe('the teas in the picker', () => {
  it('stand in the order the shop lists its types, with what is gone last', () => {
    const groups = pickGroups([tea({ name: 'Gone', left: 0 }), tea({ name: 'Liu Bao' }), tea({ name: 'S', type: 'Sheng Puer' }), tea({ name: 'O', type: 'Oolong' })], 'type');
    expect(groups.map(group => group.title)).toEqual(['Sheng', 'Dark', 'Oolong']);
    expect(groups[1].teas.map(t => t.name)).toEqual(['Liu Bao', 'Gone']);
  });

  it('by seller: a face first, then by number, and a tea with no seller last', () => {
    const groups = pickGroups([tea({ name: 'a' }), tea({ name: 'b', source: huang }), tea({ name: 'c', source: edward }), tea({ name: 'd', source: { ...huang, key: 'V40', code: 'V40', title: 'Rong', photo: '/r.jpg' } })], 'seller');
    expect(groups.map(group => group.title)).toEqual(['Rong', 'Edward', 'Huang Wei', 'No seller']);
  });

  it('are found by every word typed, accents and codes included', () => {
    const one = tea({ name: 'Aged Pu’er', year: '1990', code: 'V1T2' });
    expect(matchesPick(one, 'puer 1990')).toBe(true);
    expect(matchesPick(one, 'v1t2')).toBe(true);
    expect(matchesPick(one, 'puer 1991')).toBe(false);
  });
});

describe('the amounts', () => {
  it('climb in useful jumps and end at all that is left', () => {
    const steps = pickSteps(tea({ left: 950 }));
    expect(steps).toEqual([25, 50, 100, 250, 500, 950]);
    expect(nextStep(steps, 50, true)).toBe(100);
    expect(nextStep(steps, 60, false)).toBe(50);
    expect(nextStep(steps, 950, true)).toBeNull();
  });

  it('never start or offer more than there is', () => {
    expect(startAmount(tea({ left: 30 }))).toBe(30);
    expect(quickAmounts(tea({ left: 30 })).map(option => option.label)).toEqual(['All 30']);
  });

  it('name a whole cake in its place', () => {
    expect(quickAmounts(tea({ left: 950 }), { grams: 357, word: 'cake' }).map(option => option.label))
      .toEqual(['50 g', '100 g', '250 g', '1 cake', '500 g', 'All 950']);
  });

  it('count teaware in pieces', () => {
    const pot = tea({ unit: 'pcs', type: 'Teaware', left: 3 });
    expect(startAmount(pot)).toBe(1);
    expect(pickSteps(pot)).toEqual([1, 2, 3]);
  });
});
