import { describe, expect, it } from 'vitest';
import { readCount, readLine } from './countWords';
import { seedTeas } from './fixtures';

const here = { shop: 1460, house: 0 };

describe('the preview reads a count the way it is said', () => {
  it('reads a plain number, a sum and zero', () => {
    expect(readCount('1485', here)).toMatchObject({ ok: true, total: 1485, shop: 1485, house: 0 });
    expect(readCount('1000+485', here)).toMatchObject({ ok: true, total: 1485, summary: expect.stringContaining('= 1,485') });
    expect(readCount('1000 plus 485', here)).toMatchObject({ ok: true, total: 1485 });
    expect(readCount('0', here)).toMatchObject({ ok: true, total: 0, shop: 0, house: 0 });
  });
  it('keeps the total when only the house is said', () => {
    const now = { shop: 1485, house: 0 };
    expect(readCount('140 house', now)).toMatchObject({ ok: true, total: 1485, house: 140, shop: 1345, summary: expect.stringContaining("140 at Adrian's house, rest at The shop") });
    expect(readCount('140 house rest shop', now)).toMatchObject({ ok: true, house: 140, shop: 1345 });
  });
  it('refuses what it cannot read', () => {
    expect(readCount('lots', here).ok).toBe(false);
    expect(readCount('2000 house', here).ok).toBe(false);
  });
  it('finds teas by code, name and nickname, and new teas', () => {
    const teas = seedTeas();
    expect(readLine('V1T3 1947', teas, 'Yuan')).toMatchObject({ match: { kind: 'tea', code: 'V1T3' }, countText: '1947' });
    expect(readLine('honey orchid 1000+250', teas, 'Yuan')).toMatchObject({ match: { kind: 'tea', code: 'V17T1', how: 'nickname' } });
    expect(readLine('new: Jasmine pearls 250 g cost 120 yuan', teas, 'Yuan')).toMatchObject({ match: { kind: 'new', name: 'Jasmine pearls' }, grams: 250, cost: 120, currency: 'Yuan' });
  });
});
