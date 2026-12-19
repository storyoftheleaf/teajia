/**
 * The regions goods move between: where a tea physically sits (a stock place,
 * or a seller who still holds it) and where a buyer is. Every lane note in
 * data/logistics/lanes is named `<from>-<to>` with these ids, so a tea's place
 * and a buyer's place find their lane by name (Adrian, 2026-12-16: shipping
 * "has to be connected to the logistics routes and where the tea physically
 * is").
 */
export interface ShipRegion { id: string; name: string; country: string; holds: boolean; buyers: boolean }

export const SHIP_REGIONS: ShipRegion[] = [
  { id: 'bali', name: 'Bali', country: 'Indonesia', holds: true, buyers: true },
  { id: 'australia', name: 'Australia', country: 'Australia', holds: true, buyers: true },
  { id: 'china', name: 'China', country: 'China', holds: true, buyers: false },
  { id: 'hongkong', name: 'Hong Kong', country: 'Hong Kong', holds: true, buyers: false },
  { id: 'taiwan', name: 'Taiwan', country: 'Taiwan', holds: true, buyers: false },
  { id: 'us', name: 'United States', country: 'United States', holds: false, buyers: true },
  { id: 'uk', name: 'United Kingdom', country: 'United Kingdom', holds: false, buyers: true },
  { id: 'eu', name: 'European Union', country: 'European Union', holds: false, buyers: true },
  { id: 'pickup', name: 'Pickup in Bali', country: 'Indonesia', holds: false, buyers: true },
];

/** The 27 EU countries, as a contact might write them, all one buyer region. */
const EU_COUNTRIES = new Set(['austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czechia', 'czech republic', 'denmark', 'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg', 'malta', 'netherlands', 'the netherlands', 'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden', 'eu', 'european union']);

const BY_ID = new Map(SHIP_REGIONS.map(region => [region.id, region]));

export function shipRegion(id: unknown): ShipRegion | null {
  return typeof id === 'string' ? BY_ID.get(id.trim().toLowerCase()) ?? null : null;
}

/** Where tea can be kept: a stock place's region must be one of these. */
export const HOLDING_REGIONS = SHIP_REGIONS.filter(region => region.holds);

/** A region from a country (and city, for Bali), as contacts record them. */
export function regionFromCountry(country: unknown, city?: unknown): ShipRegion | null {
  const c = typeof country === 'string' ? country.trim().toLowerCase() : '';
  const t = typeof city === 'string' ? city.trim().toLowerCase() : '';
  if (!c) return null;
  if (c === 'indonesia') return /bali|ubud|canggu|denpasar|seminyak|sanur/.test(t) || !t ? BY_ID.get('bali')! : null;
  if (/^(usa?|united states( of america)?)$/.test(c)) return BY_ID.get('us')!;
  if (c === 'hong kong' || c === 'hk') return BY_ID.get('hongkong')!;
  if (EU_COUNTRIES.has(c)) return BY_ID.get('eu')!;
  if (/^(uk|u\.k\.|united kingdom|great britain|england|scotland|wales)$/.test(c)) return BY_ID.get('uk')!;
  return SHIP_REGIONS.find(region => region.holds && region.country.toLowerCase() === c) ?? null;
}

/** The two ends of a lane, from its id `<from>-<to>`. */
export function laneEnds(laneId: string): { from: string; to: string } | null {
  const at = laneId.indexOf('-');
  if (at <= 0) return null;
  const from = laneId.slice(0, at), to = laneId.slice(at + 1);
  return BY_ID.has(from) && (BY_ID.has(to) || to === from) ? { from, to } : null;
}
