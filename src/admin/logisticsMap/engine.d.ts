// Types for engine.js, the logistics map's drawing engine (plain JS, no
// libraries): a globe that zooms into a sea chart, the parcel calculator, the
// route log and the fill sheet. It renders into one element and reports what
// was filled through onFill; it never saves anything itself.

import type { Lane } from './lanes';

type LonLat = [number, number];

export interface MapPlace {
  id: string; name: string; sub?: string;
  kind: 'source' | 'online' | 'unknown' | 'forwarder' | 'home' | 'dest' | string;
  cur?: string; ll?: LonLat; pin?: LonLat; label?: string; short?: string; near?: boolean; to?: string;
  sellers?: string[]; facts?: string[]; route?: string; sea?: LonLat;
  /** Country of a source place; a region place lists sellers known only by country. */
  country?: string;
}
export interface MapRoute {
  id: string; service?: string; from: string | null; to: string; a: string | null; b: string; name: string;
  mode: 'air' | 'boat' | 'suitcase' | 'hand' | 'post' | 'courier' | null | string;
  basis: 'kg' | 'm3'; rate: { n: number; cur: string } | null;
  carrier: string | null; days: string | null; chal: string | null; border: string | null; facts: string[];
  path?: LonLat[]; lift?: number; at?: number;
  /** The lane note this route belongs to. */
  lane?: string;
}
export interface MapGap { label: string; go: Record<string, unknown>; done: string[] }
export interface MapFills { v: Record<string, unknown>; bills: Record<string, unknown>; sellers: Record<string, string>; via: string | null; paper: Record<string, unknown> }
export interface MapData {
  places: MapPlace[]; routes: MapRoute[];
  borders: Record<string, { name: string; what: string }>;
  parcel: { seller: string; at: string; purchases: number; ordered: string; kg: number; usd: number; options: string[] } | null;
  gaps: MapGap[];
  views: Array<{ id: string; label: string; centre?: LonLat; bounds?: [number, number, number, number]; inset?: boolean }>;
  fx: Record<string, number>; currencies: string[];
  lanes: Lane[];
  /** A likely place for a seller, from a word in their name; shown first, never saved by itself. */
  hints: Record<string, string>;
  fills: MapFills;
}
export interface MapOptions {
  onFill?: (id: string, field: string, value: unknown, extra?: unknown) => void;
  onCounts?: (counts: { known: number; gaps: number }) => void;
  /** A lane's notes slot opened (or every slot closed, with null): the page renders the note there. */
  onNote?: (slot: HTMLElement | null, laneId: string | null) => void;
  reducedMotion?: boolean; view?: string;
}
export interface MapHandle { update(data: MapData): void; destroy(): void; flyTo(viewId: string): void }

export function mountLogisticsMap(el: HTMLElement, data: MapData, opts?: MapOptions): MapHandle;
export function applyFill(fills: MapFills, id: string, field: string, value: unknown): MapFills;
