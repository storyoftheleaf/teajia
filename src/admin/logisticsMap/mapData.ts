import type { FreightBill, LogisticsService, LogisticsTracking } from '../../lib/logisticsTypes';
import type { MapData, MapPlace, MapRoute, MapGap } from './engine';
import type { Lane } from './lanes';

// What the logistics map draws, built from the shop's own records: sellers and
// where they are (contacts tagged vendor), the logistics services and the shop
// freight rate, recorded freight bills, purchases still waiting at a seller.
// Only the drawing (where a city sits, how a line bends) and the border notes
// are written here. Nothing is invented: a figure nobody has given stays null,
// and the map shows it as a gap to fill (Adrian, 2026-12-15). What each lane
// can carry, its duty and papers come from the lane notes (lanes.ts).

export interface MapVendor { id: string; name: string; city?: string | null; country?: string | null; code?: string | null }
export interface MapInputs {
  tracking: Pick<LogisticsTracking, 'orders' | 'services'> | null | undefined;
  shopRate: { rate: number | null; currency: string | null } | null;
  vendors: readonly MapVendor[];
  bills: readonly FreightBill[];
  /** Product counts by vendor name: how often a forwarder shows on the shelf. */
  shelfVendorCounts: Readonly<Record<string, number>>;
  /** USD for one unit of each currency, only for currencies the shop has a rate for. */
  usdPer: Readonly<Record<string, number>>;
  /** The lane notes in data/logistics/lanes. */
  lanes: readonly Lane[];
}

const SHOP: [number, number] = [115.3, -8.45];
const GZ: [number, number] = [112.9, 23.5];
const SZ_PORT: [number, number] = [113.6, 22.3];

interface City { id: string; name: string; sub: string; ll: [number, number]; pin?: [number, number]; label: string; cur: string; match: RegExp; save: { city: string | null; country: string } }
const CITIES: City[] = [
  { id: 'kunming', name: 'Kunming', sub: 'Yunnan, China', ll: [102.7, 25.0], label: 't', cur: 'Yuan', match: /kunming/i, save: { city: 'Kunming', country: 'China' } },
  { id: 'guangzhou', name: 'Guangzhou', sub: 'Fangcun tea market, China', ll: [113.3, 23.1], pin: GZ, label: 'bl', cur: 'Yuan', match: /guangzhou|fangcun/i, save: { city: 'Guangzhou', country: 'China' } },
  { id: 'chaozhou', name: 'Chaozhou', sub: 'Guangdong, China', ll: [116.6, 23.65], pin: [117, 24.1], label: 't', cur: 'Yuan', match: /chaozhou|chao zhou|phoenix/i, save: { city: 'Chaozhou', country: 'China' } },
  { id: 'wuyi', name: 'Wuyi Mountain', sub: 'Fujian, China', ll: [118.0, 27.75], label: 'r', cur: 'Yuan', match: /wuyi/i, save: { city: 'Wuyishan, Fujian', country: 'China' } },
  { id: 'qimen', name: 'Qimen', sub: 'Anhui, China', ll: [117.7, 29.85], label: 'r', cur: 'USD', match: /qimen|anhui/i, save: { city: 'Qimen County, Anhui', country: 'China' } },
  { id: 'hongkong', name: 'Hong Kong', sub: '', ll: [114.17, 22.3], pin: [114.7, 21.7], label: 'br', cur: 'HKD', match: /hong ?kong/i, save: { city: 'Hong Kong', country: 'Hong Kong' } },
  { id: 'taiwan', name: 'Taiwan', sub: 'Taipei and around', ll: [121.5, 25.05], pin: [121.2, 24.4], label: 'br', cur: 'NT', match: /taiwan|taipei/i, save: { city: null, country: 'Taiwan' } },
];
/** Names on shelf teas that are forwarders, not sellers. */
const FORWARDERS = [
  { id: 'bali-cargo', name: 'Bali Cargo', sea: [110.4, -10.4] as [number, number], label: 'l', from: 'taobao' },
  { id: 'hk-platform', name: 'HK Platform', sea: [117.9, 15.6] as [number, number], label: 'r', from: null },
];
const NOT_SELLERS = /suitcase|bali cargo|hk platform/i;

export const sellerLabel = (v: MapVendor) => [v.name, v.code].filter(Boolean).join(' ');

/** Which drawn place a seller belongs to, from the city and country on their contact. */
export function placeOfVendor(v: MapVendor): string {
  if (/taobao/i.test(v.name)) return 'taobao';
  const where = `${v.city ?? ''} ${v.country ?? ''}`;
  return CITIES.find(c => c.match.test(where))?.id ?? (/china/i.test(v.country ?? '') ? 'china' : 'unknown');
}

/** A place a word in the seller's name points to (Wuyi, Guangdong), offered first; Adrian taps to say yes. */
function hintOf(v: MapVendor): string | null {
  if (/guangdong|guangzhou|fangcun/i.test(v.name)) return 'guangzhou';
  return CITIES.find(c => c.match.test(v.name))?.id ?? null;
}

const countryOf = (placeId: string | null) => placeId === 'taobao' ? 'China' : CITIES.find(c => c.id === placeId)?.save.country ?? null;
const BORDER_INTO: Record<string, string> = { 'bali-shop': 'id', us: 'us', australia: 'au' };

/** The city and country to save on a seller's contact when placed on the map. */
export const placeSave = (placeId: string) => CITIES.find(c => c.id === placeId)?.save ?? null;

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const modeOfService = (s: Pick<LogisticsService, 'logistics_company_name' | 'name' | 'mode'>) =>
  /suitcase/i.test(`${s.logistics_company_name} ${s.name}`) ? 'suitcase' : s.mode === 'sea' ? 'boat' : 'air';
const billMode = (b: FreightBill) => (b.mode === 'sea' ? 'boat' : b.mode === 'air' ? 'air' : null);

function billFacts(bills: readonly FreightBill[]): { facts: string[]; days: string | null } {
  const facts: string[] = [];
  const last = bills[0];
  if (last) {
    const kg = last.weight_kg && last.weight_kg > 0 ? last.weight_kg : null;
    facts.push(`Last bill ${last.observed_on}: ${kg ? `${fmt(kg)} kg, ` : ''}${fmt(last.total_amount)} ${last.currency}`);
    if (kg) facts.push(`About ${fmt(Math.round(last.total_amount / kg))} ${last.currency} a kilo`);
  }
  facts.push(`${bills.length} ${bills.length === 1 ? 'bill' : 'bills'} saved`);
  const timed = bills.find(b => b.transit_days != null && b.transit_days > 0);
  return { facts, days: timed ? `${timed.transit_days} days` : null };
}

const PATHS: Record<string, { path: [number, number][]; lift: number; at: number }> = {
  air: { path: [GZ, [106.5, 8], SHOP], lift: 0.05, at: 0.5 },
  boat: { path: [SZ_PORT, [113.2, 17], [110.9, 11], [108.9, 4], [108.7, -2.3], [110.6, -5.2], [113.6, -6.1], [115.2, -7.3], [115.3, -8.13]], lift: 0.004, at: 0.42 },
  suitcase: { path: [GZ, [118.3, 8.5], SHOP], lift: 0.05, at: 0.5 },
};

export function buildMapData(input: MapInputs): Omit<MapData, 'fills'> {
  const services = (input.tracking?.services ?? []).filter(s => s.active);
  const orders = input.tracking?.orders ?? [];
  const companyIds = new Set([...services.map(s => s.logistics_company_id), ...orders.map(o => o.logistics_company_id).filter(Boolean)]);
  const sellers = input.vendors.filter(v => !companyIds.has(v.id) && !NOT_SELLERS.test(v.name));

  const byPlace = new Map<string, string[]>();
  const hints: Record<string, string> = {};
  for (const v of sellers) {
    const at = placeOfVendor(v);
    byPlace.set(at, [...(byPlace.get(at) ?? []), sellerLabel(v)]);
    const hint = at === 'unknown' || at === 'china' ? hintOf(v) : null;
    if (hint) hints[sellerLabel(v)] = hint;
  }

  const places: MapPlace[] = [
    ...CITIES.map(c => ({ id: c.id, name: c.name, sub: c.sub, kind: 'source', country: c.save.country, cur: c.cur, ll: c.ll, pin: c.pin, label: c.label, sellers: byPlace.get(c.id) ?? [] })),
    { id: 'taobao', name: 'Taobao', sub: 'Online, China', kind: 'online', sellers: byPlace.get('taobao') ?? [], facts: ['Objects and teaware', 'Sent through a forwarder'] },
    { id: 'china', name: 'In China, city not known', sub: 'Sellers whose city is not recorded', kind: 'region', country: 'China', sellers: byPlace.get('china') ?? [] },
    { id: 'unknown', name: 'Not placed yet', sub: 'Sellers with no place recorded', kind: 'unknown', sellers: byPlace.get('unknown') ?? [] },
    ...FORWARDERS.map(f => {
      const seen = input.shelfVendorCounts[f.name] ?? 0;
      return { id: f.id, name: f.name, sub: 'Forwarder', kind: 'forwarder', route: f.id, sea: f.sea, label: f.label, facts: seen ? [`Seen on ${seen} shelf items`] : [] };
    }),
    { id: 'bali-shop', name: 'The shop', short: 'Bali', sub: 'Bali, Indonesia', kind: 'home', ll: [115.26, -8.5], pin: SHOP, label: 'r', facts: ['Stock place'] },
    { id: 'adrian-house', name: "Adrian's house", sub: 'Bali, Indonesia', kind: 'home', ll: [115.15, -8.65], pin: [114.95, -8.4], label: 'l', facts: ['Stock place'] },
    { id: 'pickup', name: 'Bali pickup', sub: 'Handed over in Bali', kind: 'dest', near: true, pin: [114.74, -8.72], label: 'b' },
    { id: 'us', name: 'United States', to: 'to the United States', sub: 'Where the flagship checkout ships', kind: 'dest', ll: [-118.2, 34], label: 'l' },
    { id: 'australia', name: 'Australia', to: 'to Australia', sub: 'Teajia Australia, its own operator', kind: 'dest', ll: [151.2, -33.9], label: 'r' },
  ];

  const billsBy = (mode: string) => input.bills.filter(b => billMode(b) === mode);
  const airBills = billFacts(billsBy('air'));
  const routes: MapRoute[] = [{
    id: 'cn-air', from: 'China', to: 'Bali', a: 'guangzhou', b: 'bali-shop', name: 'Air freight', mode: 'air', basis: 'kg',
    rate: input.shopRate?.rate != null ? { n: input.shopRate.rate, cur: input.shopRate.currency ?? 'Yuan' } : null,
    carrier: null, days: airBills.days, chal: null, border: 'id',
    facts: ["The shop's freight rate", 'Passed on at cost', ...airBills.facts], ...PATHS.air,
  }];
  const usedPath = new Set<string>(['air']);
  for (const s of services) {
    const mode = modeOfService(s);
    const bills = mode === 'boat' ? billFacts(billsBy('boat')) : null;
    const draw = usedPath.has(mode) ? {} : PATHS[mode] ?? {};
    usedPath.add(mode);
    const fromPort = mode === 'boat' && /shenzhen/i.test(s.name) ? 'Shenzhen' : 'China';
    routes.push({
      id: `svc:${s.id}`, service: s.id, from: fromPort, to: 'Bali', a: 'guangzhou', b: 'bali-shop', name: s.name, mode, basis: s.basis === 'm3' ? 'm3' : 'kg',
      rate: { n: s.rate, cur: s.currency }, carrier: mode === 'suitcase' ? 'Adrian carries it' : s.logistics_company_name,
      days: bills?.days ?? null, chal: fromPort === 'Shenzhen' ? 'Goods must reach the Shenzhen port first' : null, border: 'id',
      facts: bills ? bills.facts : [], ...draw,
    });
  }
  for (const f of FORWARDERS) {
    routes.push({ id: f.id, from: f.from ? 'Taobao, China' : null, to: 'Bali', a: f.from, b: 'bali-shop', name: f.name, mode: null, basis: 'kg', rate: null, carrier: f.name, days: null, chal: null, border: 'id', facts: [] });
  }
  const count = (id: string) => (byPlace.get(id) ?? []).length;
  routes.push(
    { id: 'tw', from: 'Taiwan', to: 'Bali', a: 'taiwan', b: 'bali-shop', name: 'Taiwan to Bali', mode: null, basis: 'kg', rate: null, carrier: null, days: null, chal: null, border: 'id', facts: [`${count('taiwan')} sellers here`], path: [[121.2, 24.4], [124.5, 8], SHOP], lift: 0.04, at: 0.4 },
    { id: 'hk', from: 'Hong Kong', to: 'Bali', a: 'hongkong', b: 'bali-shop', name: 'Hong Kong to Bali', mode: null, basis: 'kg', rate: null, carrier: null, days: null, chal: null, border: 'id', facts: [`${count('hongkong')} sellers here`], path: [[114.7, 21.7], [114.6, 7], SHOP], lift: 0.03, at: 0.66 },
    { id: 'pickup', from: 'Bali', to: 'Bali pickup', a: 'bali-shop', b: 'pickup', name: 'Pickup', mode: 'hand', basis: 'kg', rate: { n: 0, cur: '' }, carrier: 'Agreed handover', days: 'When agreed', chal: 'Buyer asks for it', border: null, facts: [], path: [SHOP, [115.12, -8.95], [114.74, -8.72]], lift: 0, at: 0.5 },
    { id: 'us', from: 'Bali', to: 'United States', a: 'bali-shop', b: 'us', name: 'Bali to the US', mode: null, basis: 'kg', rate: null, carrier: null, days: null, chal: 'Postage quoted by hand, per order', border: 'us', facts: ['The flagship checkout ships only here'], at: 0.12 },
    { id: 'au', from: 'Bali', to: 'Australia', a: 'bali-shop', b: 'australia', name: 'Bali to Australia', mode: null, basis: 'kg', rate: null, carrier: null, days: null, chal: null, border: 'au', facts: ['Teajia Australia has its own operator'], at: 0.55 },
  );

  // The biggest order still sitting at a seller with no forwarder chosen.
  const waiting = new Map<string, { purchases: number; kg: number; usd: number }>();
  for (const o of orders) {
    if (o.logistics_company_id || o.logistics_arrived_at) continue;
    let kg = 0; let usd = 0;
    for (const l of o.lines) {
      const left = Math.max(0, l.expected_quantity - l.received_quantity - l.cancelled_quantity);
      if (!left) continue;
      if (l.unit === 'g') kg += left / 1000;
      const per = l.original_cost_currency ? input.usdPer[l.original_cost_currency] : undefined;
      if (l.original_cost_amount != null && per != null && l.expected_quantity > 0) usd += l.original_cost_amount * per * (left / l.expected_quantity);
    }
    if (!kg && !usd) continue;
    const key = o.vendor_name ?? 'A seller';
    const was = waiting.get(key) ?? { purchases: 0, kg: 0, usd: 0 };
    waiting.set(key, { purchases: was.purchases + 1, kg: was.kg + kg, usd: was.usd + usd });
  }
  const [biggest] = [...waiting.entries()].sort((a, b) => b[1].kg - a[1].kg);
  const sellerOf = biggest ? sellers.find(v => v.name === biggest[0]) : undefined;
  const parcel = biggest ? {
    seller: sellerOf ? sellerLabel(sellerOf) : biggest[0], at: sellerOf ? placeOfVendor(sellerOf) : 'guangzhou',
    purchases: biggest[1].purchases, ordered: '', kg: Math.round(biggest[1].kg * 10) / 10, usd: Math.round(biggest[1].usd),
    options: routes.filter(r => r.a === 'guangzhou' || FORWARDERS.some(f => f.id === r.id)).map(r => r.id),
  } : null;

  // Each lane note belongs to the shop routes on it; a lane with none is drawn from the note alone.
  const lanes = [...input.lanes];
  for (const r of routes) {
    r.lane = lanes.find(l => l.covers.includes(r.id) || (l.fromCountry != null && l.b === r.b && countryOf(r.a) === l.fromCountry))?.id;
  }
  for (const l of lanes) {
    if (l.a === l.b || routes.some(r => r.lane === l.id)) continue;
    routes.push({ id: `lane:${l.id}`, lane: l.id, from: l.from, to: l.to, a: l.a, b: l.b, name: `${l.from} to ${l.to}`, mode: null, basis: 'kg', rate: null, carrier: null, days: null, chal: null, border: BORDER_INTO[l.b] ?? null, facts: [] });
  }

  // The questions that would teach the most, running lanes first; the map shows three.
  // Bringing tea home comes before sending it out.
  const asked = lanes.filter(l => l.next).sort((x, y) => Number(y.b === 'bali-shop' && y.status === 'running') - Number(x.b === 'bali-shop' && x.status === 'running'));
  const gaps: MapGap[] = asked.map(l => ({ label: l.next as string, go: { lane: l.id }, done: [`key:lane:${l.id}:answer`] }));
  gaps.splice(1, 0, { label: 'Where {unplaced} are', go: { panel: 'sortsec' }, done: ['sellers-placed'] });

  const currencies = ['Yuan', 'USD', 'IDR', 'HKD', 'NT', 'AUD'];
  return {
    places, routes, parcel, gaps, lanes, hints,
    borders: {
      id: { name: 'Into Indonesia', what: 'Customs (Bea Cukai) on parcels and cargo. Duty and tax on imported goods.' },
      us: { name: 'Into the US', what: 'Tea counts as food: commercial shipments need FDA prior notice. Small parcels pay duty since 2025.' },
      au: { name: 'Into Australia', what: 'Biosecurity rules (BICON) for tea and for wooden or clay teaware.' },
    },
    views: [
      { id: 'globe', label: 'Globe', centre: [120, 6] },
      { id: 'chart', label: 'Chart', bounds: [99.5, 124.5, -11.8, 35.6] },
      { id: 'bali', label: 'Bali', bounds: [114.3, 115.9, -9.02, -7.82], inset: false },
      { id: 'pacific', label: 'Pacific', centre: [178, 14] },
    ],
    fx: Object.fromEntries(currencies.filter(c => input.usdPer[c] != null).map(c => [c, input.usdPer[c]])),
    currencies,
  };
}
