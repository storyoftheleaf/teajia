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
  /** Each seller's own page, where their city is set. */
  sellerLinks: Record<string, string>;
  fills: MapFills;
}
export interface MapOptions {
  onFill?: (id: string, field: string, value: unknown, extra?: unknown) => void;
  onCounts?: (counts: { known: number; gaps: number }) => void;
  /** The open lane's notes slot (null when there is none): the page renders the note there. */
  onNote?: (slot: HTMLElement | null, laneId: string | null) => void;
  /** A link inside the map was chosen (a seller's page): the page navigates. */
  onGo?: (href: string) => void;
  /** A sheet opened (its id, e.g. route:cn-air) or closed (null): the page makes each a history step. */
  onSheet?: (id: string | null) => void;
  /** The lane to open in the lanes panel first (its id, e.g. bali-us). */
  lane?: string | null;
  /** Show the routes as a grid (buyer places down, origins across) rather than fanned in. */
  grid?: boolean;
  /** The Routes / Grid switch was used: the page makes it a history step. */
  onGrid?: (on: boolean) => void;
  reducedMotion?: boolean; view?: string;
}
export interface MapHandle { update(data: MapData): void; destroy(): void; flyTo(viewId: string): void; /** Open the sheet a history step names (null closes), without onSheet. */ show(id: string | null): void; /** Switch the routes between grid and fanned in, without onGrid. */ grid(on: boolean): void }

export function mountLogisticsMap(el: HTMLElement, data: MapData, opts?: MapOptions): MapHandle;
export function applyFill(fills: MapFills, id: string, field: string, value: unknown): MapFills;
