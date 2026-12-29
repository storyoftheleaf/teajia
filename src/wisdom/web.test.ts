import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import web from './generated/wisdomGraph.json';
import { buildWeb, chainOf, teasUnder, webGaps, type ShopTeaInput } from './web';
import { groupsFor, sayTies } from '../pages/wisdom/webDraw';

const graph = web as unknown as { teas: Array<{ id: string }> };
const shop: ShopTeaInput[] = graph.teas.map(tea => ({ id: tea.id, name: tea.id, href: `/shop/product/${tea.id}`, type: 'Sheng Puer', notes: [] }));
shop.push({ id: 'yancha-test', name: 'Rock tea', href: '/shop/product/yancha-test', type: 'Oolong', originRegion: 'Wuyi Mountains, Fujian', notes: ['dried apricot', 'mineral'] });
shop.push({ id: 'yancha-two', name: 'Rock tea two', href: '/shop/product/yancha-two', type: 'Oolong', originRegion: 'Wuyi Mountains', notes: ['apricot'] });
shop.push({ id: 'muzha-test', name: 'Muzha tea', href: '/shop/product/muzha-test', type: 'Oolong', originRegion: 'Muzha', notes: [] });
const built = buildWeb(shop);
const groups = (id: string) => Object.fromEntries(groupsFor(built, id, { allTeas: true }).map(group => [group.cap, group.ids]));

describe('the Wisdom web, read', () => {
  it('ties a word open to any tea to the types of the teas that carry it', () => {
    expect(groups('shen-xiang')['found on']).toEqual(expect.arrayContaining(['sheng']));
  });

  it('says where a type is made, and the place what is made there', () => {
    expect(groups('tieguanyin')['made in']).toEqual(['anxi']);
    expect(groups('anxi')['made here']).toEqual(['tieguanyin']);
    expect(sayTies(built, 'anxi')).toContain('is home to Tieguanyin');
  });

  it('ties a shop tea to its place by the shop origin, and teas by the notes they share', () => {
    expect(teasUnder(built, 'wuyi-mountains')).toEqual(expect.arrayContaining(['t:yancha-test', 't:yancha-two']));
    expect(teasUnder(built, 'fujian')).toContain('t:yancha-test');
    expect(built.N.has('n:apricot')).toBe(true);
    expect(groups('t:yancha-test')['tastes of']).toContain('n:apricot');
  });

  it('ties a plant to the place it grows in, its parents, and the shop teas made from it', () => {
    expect(chainOf(built, 'rou-gui')).toEqual(['wuyi-mountains', 'fujian', 'c:china']);
    expect(groups('rou-gui')['grows in']).toEqual(['wuyi-mountains']);
    expect(groups('wuyi-mountains')['plants from here']).toContain('rou-gui');
    expect(groups('huang-guan-yin')['comes from']).toEqual(['tie-guan-yin', 'huang-jin-gui']);
    expect(groups('tie-guan-yin')['parent of']).toEqual(['huang-guan-yin', 'jin-mu-dan']);
    const withPlant = buildWeb([{ id: 'x', name: 'X', href: '/x', type: 'Oolong', notes: [], plants: ['rou-gui'] }]);
    expect(teasUnder(withPlant, 'rou-gui')).toEqual(['t:x']);
  });

  it('names only stand-in pictures that exist', () => {
    const missing = [...built.N.values()].map(node => node.leaf).filter(leaf => leaf && !existsSync(`public${leaf}`));
    expect(missing).toEqual([]);
  });

  it('walks a place up to its country, nearest first', () => {
    expect(chainOf(built, 'bingdao')).toEqual(['lincang', 'yunnan', 'c:china']);
  });

  it('keeps a country that has its own page as that one page', () => {
    expect(chainOf(built, 'uji')).toEqual(['japan']);
    expect(built.N.has('c:japan')).toBe(false);
    expect(built.N.has('c:taiwan')).toBe(false);
  });

  it('shows only teas the shop lists', () => {
    expect(buildWeb([]).teas.size).toBe(0);
    expect(groupsFor(buildWeb([]), 'shen-xiang').some(group => group.cap.startsWith('teas'))).toBe(false);
  });

  it('finds a tea whose place stops above a narrower place it knows', () => {
    const { shallow } = webGaps(built);
    // Wuyi Mountains has narrower pages (Zhengyan, Tongmu); Muzha has none.
    expect(shallow.some(gap => gap.node.id === 't:yancha-test')).toBe(true);
    expect(shallow.some(gap => gap.node.id === 't:muzha-test')).toBe(false);
    expect(shallow.every(gap => gap.node.kind === 'tea')).toBe(true);
  });
});
