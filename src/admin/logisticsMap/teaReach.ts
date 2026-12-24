// Where one tea can go, worked out from where it physically is (Adrian,
// 2026-12-16: shipping "has to be connected to the logistics routes and where
// the tea physically is before I can actually add one").
//
// A tea sits at the shop's stock places (each with a region) and, before it is
// bought in, at its seller. Lane notes are named `<from>-<to>` by region
// (data/logistics/lanes, shared/shipRegions.ts), so each place finds the lanes
// that leave it by name. For each place a buyer can be, this lists every way
// the tea could reach them: straight from a place that holds it, straight from
// the seller, or from the seller through Bali.

import { laneEnds, shipRegion, SHIP_REGIONS } from '../../../shared/shipRegions';
import type { Lane, LaneWay } from './lanes';

export interface HeldAt { name: string; amount: number; region: string | null }
export interface Seller { name: string; region: string | null }

export interface ReachOption {
  /** 'held': from a place holding it; 'seller': the seller posts it; 'via': seller to a place, then on. */
  kind: 'held' | 'seller' | 'via';
  /** Who or where it leaves from, in words: "The shop (Bali)", "the seller (China)". */
  from: string;
  /** The lanes it travels, in order. */
  lanes: Lane[];
  /** How much is there now, for places that hold it. */
  amount: number | null;
  /** The places, each with its own amount, for a held option. */
  at?: HeldAt[];
}

export interface Reach {
  dest: { id: string; name: string };
  options: ReachOption[];
}

export interface TeaReach {
  /** Places holding some of the tea that nobody has put on the map yet. */
  unplacedPlaces: string[];
  /** Grams (or pieces) nobody has given a place. */
  notPlaced: number;
  reach: Reach[];
}

const BUYER_REGIONS = SHIP_REGIONS.filter(region => region.buyers && region.id !== 'bali');

function lanesBy(lanes: Lane[]): Map<string, Lane> {
  const out = new Map<string, Lane>();
  for (const lane of lanes) if (laneEnds(lane.id)) out.set(lane.id, lane);
  return out;
}

const label = (name: string, region: string | null) => {
  const where = region ? shipRegion(region)?.name : null;
  return where && where.toLowerCase() !== name.toLowerCase() ? `${name} (${where})` : name;
};

export function teaReach(input: { held: HeldAt[]; notPlaced: number; seller: Seller | null; lanes: Lane[] }): TeaReach {
  const lanes = lanesBy(input.lanes);
  const holding = input.held.filter(place => place.amount > 0);
  const reach: Reach[] = BUYER_REGIONS.map(dest => {
    const options: ReachOption[] = [];
    // Places in one region leave by the same lane: one line, every place named.
    const byRegion = new Map<string, HeldAt[]>();
    for (const place of holding) if (place.region) byRegion.set(place.region, [...(byRegion.get(place.region) ?? []), place]);
    for (const [region, places] of byRegion) {
      const lane = lanes.get(`${region}-${dest.id}`);
      if (!lane) continue;
      const amount = places.reduce((sum, place) => sum + place.amount, 0);
      options.push({ kind: 'held', from: label(places.map(place => place.name).join(' and '), region), lanes: [lane], amount, at: places });
    }
    const sellerRegion = input.seller?.region ?? null;
    if (input.seller && sellerRegion && !holding.some(place => place.region === sellerRegion)) {
      const sellerName = shipRegion(sellerRegion)?.name ?? sellerRegion;
      const direct = lanes.get(`${sellerRegion}-${dest.id}`);
      if (direct) options.push({ kind: 'seller', from: sellerName, lanes: [direct], amount: null });
      // Bought in to Bali first, then sent on, when Bali sends there.
      const inbound = lanes.get(`${sellerRegion}-bali`);
      const onward = lanes.get(`bali-${dest.id}`);
      // Only worth naming when no place already holds it on a lane there.
      if (inbound && onward && sellerRegion !== 'bali' && !options.some(o => o.kind === 'held')) options.push({ kind: 'via', from: sellerName, lanes: [inbound, onward], amount: null });
    }
    return { dest: { id: dest.id, name: dest.name }, options };
  });
  return {
    unplacedPlaces: holding.filter(place => !place.region).map(place => place.name),
    notPlaced: Math.max(0, input.notPlaced),
    reach,
  };
}

/** The way most worth naming on a lane: the first with a cost, else the first. */
export function leadWay(lane: Lane): LaneWay | null {
  return lane.ways.find(way => way.kind !== 'hand' && way.cost) ?? lane.ways.find(way => way.cost) ?? lane.ways[0] ?? null;
}

/** One line on how an option travels: way, cost, days, the smallest order. */
export function optionLine(option: ReachOption): string {
  const parts: string[] = [];
  for (const lane of option.lanes) {
    const way = leadWay(lane);
    const name = way?.name ?? lane.carrier;
    if (lane.status === 'unknown' && name && !way?.cost && !lane.cost) {
      parts.push(`Check ${name}`);
      continue;
    }
    const bits = [name, way?.cost ?? lane.cost, way?.days ?? lane.days].filter(Boolean);
    parts.push(bits.length ? bits.join(' · ') : 'not charted yet');
  }
  const min = option.lanes.map(lane => lane.minOrder).find(Boolean);
  return parts.join(', then ') + (min ? ` · smallest order ${min}` : '');
}
