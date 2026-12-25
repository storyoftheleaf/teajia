import { describe, expect, it } from 'vitest';
import { LANES } from './lanes';
import { optionLine, teaReach } from './teaReach';
import { laneEnds } from '../../../shared/shipRegions';

const reachTo = (result: ReturnType<typeof teaReach>, dest: string) => result.reach.find(r => r.dest.id === dest)!.options;

describe('where a tea can go', () => {
  it('names every lane note by the regions it joins', () => {
    for (const lane of LANES) expect(laneEnds(lane.id), lane.id).not.toBeNull();
  });

  it('sends tea held in Bali along the Bali lanes', () => {
    const result = teaReach({ held: [{ name: 'The shop', amount: 300, region: 'bali' }], notPlaced: 0, seller: null, lanes: LANES });
    expect(reachTo(result, 'us').map(o => [o.kind, o.from, o.lanes.map(l => l.id)])).toEqual([['held', 'The shop (Bali)', ['bali-us']]]);
    expect(reachTo(result, 'pickup')[0].lanes[0].id).toBe('bali-pickup');
    expect(optionLine(reachTo(result, 'us')[0])).toBe('Check Pos Ekspor');
  });

  it('keeps the unconfirmed Bali trials out of the cost and delivery estimates', () => {
    const result = teaReach({ held: [{ name: 'The shop', amount: 100, region: 'bali' }], notPlaced: 0, seller: null, lanes: LANES });
    for (const [dest, first] of [['us', 'Pos Ekspor'], ['uk', 'Pos Indonesia EMS'], ['eu', 'Pos Ekspor']]) {
      const option = reachTo(result, dest)[0];
      expect(optionLine(option)).toBe(`Check ${first}`);
      const [lane] = option.lanes;
      expect(lane).toMatchObject({ status: 'unknown', cost: null, days: null, minOrder: null });
      expect(lane.ways.map(way => way.name)).toContain('Pos Indonesia EMS');
      expect(lane.ways.every(way => !way.cost && !way.days)).toBe(true);
    }
  });

  it('names the seller beside a held place, without the trip through Bali', () => {
    const result = teaReach({ held: [{ name: 'The shop', amount: 300, region: 'bali' }], notPlaced: 0, seller: { name: 'Lao Cheng', region: 'china' }, lanes: LANES });
    expect(reachTo(result, 'us').map(o => o.kind)).toEqual(['held', 'seller']);
  });

  it('adds the seller, straight and through Bali, when the shop holds none there', () => {
    const result = teaReach({ held: [{ name: 'The shop', amount: 0, region: 'bali' }], notPlaced: 0, seller: { name: 'Lao Cheng', region: 'china' }, lanes: LANES });
    const au = reachTo(result, 'australia');
    expect(au.map(o => [o.kind, o.lanes.map(l => l.id)])).toEqual([['seller', ['china-australia']], ['via', ['china-bali', 'bali-australia']]]);
    expect(optionLine(au[0])).toContain('smallest order A$100');
  });

  it('says which holding places are not on the map yet', () => {
    const result = teaReach({ held: [{ name: "Adrian's house", amount: 60, region: null }], notPlaced: 40, seller: null, lanes: LANES });
    expect(result.unplacedPlaces).toEqual(["Adrian's house"]);
    expect(result.notPlaced).toBe(40);
    expect(reachTo(result, 'us')).toEqual([]);
  });
});

describe('places in one region', () => {
  it('leave by one lane, on one line', () => {
    const result = teaReach({ held: [{ name: 'The shop', amount: 300, region: 'bali' }, { name: "Adrian's house", amount: 60, region: 'bali' }], notPlaced: 0, seller: null, lanes: LANES });
    const us = result.reach.find(r => r.dest.id === 'us')!.options;
    expect(us).toHaveLength(1);
    expect(us[0]).toMatchObject({ kind: 'held', from: "The shop and Adrian's house (Bali)", amount: 360 });
  });
});

describe('ways carry who to reach and when it was checked', () => {
  it('reads contact and checked from a way line', async () => {
    const { parseLane, waySlug } = await import('./lanes');
    const lane = parseLane('---\nid: bali-us\nb: us\nway: courier | DHL | Rp 1 | 2 days | | Fast | https://dhl.com | 16 Dec 2026, their page\n---\n')!;
    expect(lane.ways[0]).toMatchObject({ name: 'DHL', contact: 'https://dhl.com', checked: '16 Dec 2026, their page' });
    expect(waySlug('Shipping From Bali (Australian-owned)')).toBe('shipping-from-bali-australian-owned');
  });

  it('keeps Adrian\'s word on a way in the shop', async () => {
    const { isShopFillKey } = await import('../../lib/logisticsMapFills');
    expect(isShopFillKey('way:bali-australia:pos-indonesia-ems:story')).toBe(true);
    expect(isShopFillKey('way:bali-australia:pos indonesia:story')).toBe(false);
  });
});
