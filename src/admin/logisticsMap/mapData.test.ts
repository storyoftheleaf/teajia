import { describe, expect, it } from 'vitest';
import { buildMapData, placeOfVendor, placeSave } from './mapData';
import { LANES, parseLane } from './lanes';
import type { LogisticsTracking } from '../../lib/logisticsTypes';

const tracking = {
  services: [
    { id: 's1', logistics_company_id: 'c1', logistics_company_name: 'Suibo Logistics', name: 'Boat, Shenzhen to Bali', mode: 'sea', basis: 'm3', rate: 5112, currency: 'Yuan', active: true },
    { id: 's2', logistics_company_id: 'c2', logistics_company_name: 'Suitcase', name: 'Suitcase', mode: 'air', basis: 'kg', rate: 0, currency: 'Yuan', active: true },
  ],
  orders: [{
    purchase_id: 'p1', receipt_id: null, vendor_name: 'Lao Cheng', logistics_company_id: null, logistics_company_name: null,
    inbound_courier: null, inbound_tracking_number: null, logistics_arrived_at: null,
    lines: [
      { id: 'l1', product_id: 'a', product_name: 'Ripe', unit: 'g', expected_quantity: 2000, received_quantity: 0, cancelled_quantity: 0, available_quantity: 2000, original_cost_amount: 850, original_cost_currency: 'Yuan', image_url: null, source_url: null },
      { id: 'l2', product_id: 'b', product_name: 'Cup', unit: 'unit', expected_quantity: 4, received_quantity: 0, cancelled_quantity: 0, available_quantity: 4, original_cost_amount: 40, original_cost_currency: 'Yuan', image_url: null, source_url: null },
    ],
  }],
} as unknown as LogisticsTracking;

const build = () => buildMapData({
  tracking,
  shopRate: { rate: 85, currency: 'Yuan' },
  vendors: [
    { id: 'v17', name: 'Lao Cheng', city: 'Guangzhou, Guangdong', country: 'China', code: 'V17' },
    { id: 'v8', name: 'Linda', city: null, country: 'China', code: 'V8' },
    { id: 'c1', name: 'Suibo Logistics' },
  ],
  bills: [{ leg: 'Shenzhen to Bali by boat', mode: 'sea', total_amount: 3813, currency: 'Yuan', weight_kg: 105.1, transit_days: null, observed_on: '2026-11-06' }],
  shelfVendorCounts: { 'Bali Cargo': 88 },
  usdPer: { Yuan: 0.14, USD: 1 },
  lanes: LANES,
});

describe('logistics map data', () => {
  it('places a seller by the city on their contact, and leaves the rest unplaced', () => {
    expect(placeOfVendor({ id: '1', name: 'X', city: 'Kunming', country: 'China' })).toBe('kunming');
    expect(placeOfVendor({ id: '2', name: 'Y', city: null, country: 'Taiwan' })).toBe('taiwan');
    expect(placeOfVendor({ id: '3', name: 'Z', city: null, country: 'China' })).toBe('china');
    expect(placeOfVendor({ id: '4', name: 'W', city: null, country: null })).toBe('unknown');
    expect(placeSave('guangzhou')).toEqual({ city: 'Guangzhou', country: 'China' });
    expect(placeSave('unknown')).toBeNull();
  });

  it('draws the shop rate and every service as routes, with the boat bill as fact', () => {
    const d = build();
    const air = d.routes.find(r => r.id === 'cn-air');
    expect(air?.rate).toEqual({ n: 85, cur: 'Yuan' });
    const boat = d.routes.find(r => r.mode === 'boat');
    expect(boat).toMatchObject({ id: 'svc:s1', basis: 'm3', rate: { n: 5112, cur: 'Yuan' }, carrier: 'Suibo Logistics', from: 'Shenzhen', days: null });
    expect(boat?.facts).toContain('About 36 Yuan a kilo');
    expect(d.routes.find(r => r.id === 'svc:s2')?.mode).toBe('suitcase');
  });

  it('keeps logistics companies off the seller list', () => {
    const d = build();
    const sellers = d.places.flatMap(p => p.sellers ?? []);
    expect(sellers).toEqual(expect.arrayContaining(['Lao Cheng V17', 'Linda V8']));
    expect(sellers.some(s => s.startsWith('Suibo'))).toBe(false);
    expect(d.places.find(p => p.id === 'guangzhou')?.sellers).toEqual(['Lao Cheng V17']);
  });

  it('shows the order still waiting at a seller, weighed by its grams', () => {
    const { parcel } = build();
    expect(parcel).toMatchObject({ seller: 'Lao Cheng V17', at: 'guangzhou', purchases: 1, kg: 2, usd: 125 });
    expect(parcel?.options).toContain('svc:s1');
  });

  it('only converts money the shop has a rate for', () => {
    expect(build().fx).toEqual({ Yuan: 0.14, USD: 1 });
  });

  it('reads every lane note, with a destination and a status', () => {
    expect(LANES.length).toBeGreaterThanOrEqual(8);
    for (const l of LANES) {
      expect(l.b, l.id).toBeTruthy();
      expect(['running', 'possible', 'unknown']).toContain(l.status);
    }
    expect(parseLane('no head block')).toBeNull();
    expect(parseLane('---\nid: y\nb: us\nway: post | Pos Indonesia | | 12 days | | Paused in 2025\nway: boat | Not a kind\n---\n')?.ways).toEqual([
      { kind: 'post', name: 'Pos Indonesia', cost: null, days: '12 days', min: null, challenge: 'Paused in 2025', contact: null, checked: null },
    ]);
    expect(parseLane('---\nid: x\nb: us\ntea: perhaps\n---\nNotes')).toMatchObject({ id: 'x', tea: 'unknown', status: 'unknown', note: 'Notes' });
    expect(parseLane('---\nid: z\nb: australia\nmin_order: A$100 an order\n---\n')?.minOrder).toBe('A$100 an order');
  });

  it('puts each route on its lane, and draws lanes nobody ships on yet', () => {
    const d = build();
    expect(d.routes.find(r => r.id === 'cn-air')?.lane).toBe('china-bali');
    expect(d.routes.find(r => r.id === 'svc:s1')?.lane).toBe('china-bali');
    expect(d.routes.find(r => r.id === 'au')?.lane).toBe('bali-australia');
    expect(d.routes.find(r => r.id === 'lane:china-australia')).toMatchObject({ a: 'guangzhou', b: 'australia', border: 'au' });
    expect(d.routes.every(r => r.lane)).toBe(true);
    expect(d.routes.some(r => r.lane === 'australia-australia')).toBe(false);
  });

  it('asks only lane questions, home lanes first, and links each seller to their page', () => {
    const d = build();
    expect(d.gaps[0].go).toEqual({ lane: 'china-bali' });
    expect(d.gaps.every(g => 'lane' in g.go)).toBe(true);
    expect(d.places.find(p => p.id === 'china')?.sellers).toEqual(['Linda V8']);
    expect(d.sellerLinks['Linda V8']).toBe('/admin/vendors/v8');
  });
});
