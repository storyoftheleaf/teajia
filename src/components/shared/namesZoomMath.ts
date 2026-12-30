/**
 * The movement of the zooming names (NamesZoom), as plain arithmetic.
 *
 * One number says how far in the reader is: 0 is the list as it sits on the page, 1 is one name filling
 * the window. Scroll, pinch and click only ever change that number, so every place on the way in is the
 * same place on the way out. The idea is Chuanqi Sun's continuous-ui (MIT, code.chuanqisun.com/continuous-ui).
 */
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const smooth = (value: number) => { const x = clamp(value, 0, 1); return x * x * (3 - 2 * x); };

/** Wheel pixels from the list to a full page. The original's rate: 0.0017 of a doubling per pixel. */
const WHEEL_TRAVEL = 770;
/** A pinch on a trackpad arrives as a wheel with ctrl held, in much smaller steps. */
const PINCH_GAIN = 4.7;
/** How long a flick may still be running after the list is back on the page. */
export const INERTIA_MS = 220;

/** A flick running on after the list is back: when it began and how strong, its last event and how strong that was. */
export interface Coast { since: number; first: number; at: number; size: number }
/** The flick with this event added, or null once it has died down, been pushed again, or turned out to be a hand still scrolling. */
export function stillCoasting(coast: Coast | null, deltaY: number, now: number): Coast | null {
  if (!coast) return null;
  const size = Math.abs(deltaY), first = coast.first || size, ran = now - coast.since;
  if (now - coast.at > INERTIA_MS || size > coast.size * 1.4 + 4 || ran > (size < first * 0.6 ? 1600 : 700)) return null;
  return { since: coast.since, first, at: now, size };
}

export interface WheelLike { deltaY: number; deltaMode: number; ctrlKey: boolean }
/** How much deeper one wheel event goes. Up, or fingers spreading, goes in, as on a map. */
export function wheelStep(event: WheelLike): number {
  const pixels = event.deltaY * (event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 300 : 1);
  return clamp(-pixels * (event.ctrlKey ? PINCH_GAIN : 1), -260, 260) / WHEEL_TRAVEL;
}
/** The same for Safari, which reports a pinch as a growing scale. */
export const pinchStep = (scale: number, before: number) => Math.log(scale / before) / 0.0017 / WHEEL_TRAVEL;

/** The point the reader aimed at: its place in the window, and how far down the row it is. */
export interface Aim { y: number; part: number }

export interface RowHeights {
  count: number; height: number; depth: number; active: number | null;
  /** What the pointed-at row needs to show its first words. */
  open: number;
  /** Rows tied to the active one give way last. */
  kin?: ReadonlySet<number>;
  aim?: Aim | null;
}

/**
 * Every row's height at one depth. They always add up to the whole, so nothing jumps: as one row grows
 * the rest give way, the far ones first, and the point under the pointer stays under the pointer.
 */
export function rowHeights({ count, height, depth, active, open, kin, aim }: RowHeights): number[] {
  if (active === null || count < 2) return Array.from({ length: count }, () => height / count);
  const start = clamp(open, height / count, Math.max(height / count, height * 0.8));
  // Even all the way: a scroll from either end shows at once, with no stretch where nothing seems to happen.
  const grown = clamp(depth, 0, 1) ** 0.85;
  const own = start + (height - start) * grown;
  const rest = height - own;
  const floor = Math.min(22, rest / (count - 1)) * (1 - clamp(grown * 2.2, 0, 1));
  const weight = Array.from({ length: count }, (_, i) => i === active ? 0
    : 1 / (1 + Math.abs(i - active) * (0.2 + grown * 0.65)) + (kin?.has(i) ? grown * 0.7 : 0));
  const total = weight.reduce((sum, w) => sum + w, 0);
  const heights = weight.map((w, i) => i === active ? own : floor + (rest - floor * (count - 1)) * w / total);
  if (!depth || !aim || rest < 0.5) return heights;
  const above = heights.slice(0, active).reduce((sum, h) => sum + h, 0);
  const wanted = active === 0 ? 0 : active === count - 1 ? rest : clamp(aim.y - aim.part * own, 0, rest);
  const placed = above + (wanted - above) * clamp(depth * 7, 0, 1);
  return heights.map((h, i) => i === active ? h
    : i < active ? h * placed / above
    : h * (rest - placed) / (rest - above));
}

export interface Box { x: number; y: number; w: number; h: number }
/** The list grows from its place on the page to the whole window. */
export function frameAt(rest: Box, full: Box, depth: number): Box {
  const f = clamp(depth, 0, 1);
  const mix = (a: number, b: number) => a + (b - a) * f;
  return { x: mix(rest.x, full.x), y: mix(rest.y, full.y), w: mix(rest.w, full.w), h: mix(rest.h, full.h) };
}
