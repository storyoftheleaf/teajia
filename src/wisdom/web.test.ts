import { describe, expect, it } from 'vitest';
import { WEB_TEAS, chainAbove, tiesOf, webGaps, type ShopTea } from './web';

const shop = new Map<string, ShopTea>([...WEB_TEAS.keys()].map(id => [id, { id, name: id, href: `/shop/product/${id}` }]));
const kinds = (id: string) => Object.fromEntries(tiesOf(id, shop).map(group => [group.kind, group.nodes.map(node => node.id)]));

describe('the Wisdom web, read', () => {
  it('ties a word open to any tea to the types of the teas that carry it', () => {
    const ginseng = kinds('page:shen-xiang');
    expect(ginseng['found-on']).toEqual(expect.arrayContaining(['page:sheng', 'page:shou']));
    expect(ginseng.teas?.length).toBeGreaterThan(0);
  });

  it('walks a place up to its country, nearest first', () => {
    expect(chainAbove('bingdao').map(node => node.id)).toEqual(['page:lincang', 'page:yunnan', 'country:china']);
  });

  it('shows only teas the shop lists', () => {
    expect(kinds('page:shen-xiang').teas).toBeDefined();
    expect(tiesOf('page:shen-xiang', new Map()).some(group => group.kind === 'teas')).toBe(false);
    const [unlisted] = WEB_TEAS.keys();
    expect(tiesOf(`tea:${unlisted}`, new Map())).toEqual([]);
  });

  it('finds a tea whose place stops above a known narrower place', () => {
    const { shallow, empty } = webGaps(shop);
    expect(shallow.some(gap => gap.why.startsWith('Stops at'))).toBe(true);
    for (const gap of shallow) expect(gap.node.id.startsWith('tea:')).toBe(true);
    for (const gap of empty) expect(gap.node.kind).toBe('page');
  });
});
