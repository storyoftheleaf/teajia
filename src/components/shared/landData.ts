/**
 * The land's real heights, as `scripts/region-land.py` packs them: one patch of ground a file.
 * Everything here is plain arithmetic; the drawing and the moving are `landZoomStage.ts`.
 *
 * The world is Web Mercator, measured from the map's own corner and a thousand to the globe's
 * width: x runs east, y runs south.
 */
import { clamp, smooth } from './namesZoomMath';

export interface Land {
  /** West, north, east and south edges. */
  box: [number, number, number, number];
  width: number; height: number;
  /** Kilometres above the sea, row by row from the north west. */
  metres: Float32Array;
}

const down = (lat: number) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
const CORNER = [(66 + 180) / 360, down(47)] as const;
export const eastOf = (lon: number) => ((lon + 180) / 360 - CORNER[0]) * 1000;
export const southOf = (lat: number) => (down(lat) - CORNER[1]) * 1000;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One unpacked patch: each height was stored as its difference from what its neighbours suggest. */
export function readLand(bytes: ArrayBuffer): Land {
  const view = new DataView(bytes), width = view.getUint16(32, true), height = view.getUint16(34, true), step = view.getFloat32(36, true) / 1000;
  const count = width * height, high = new Uint8Array(bytes, 40, count), low = new Uint8Array(bytes, 40 + count, count);
  const steps = new Int32Array(count), metres = new Float32Array(count);
  for (let y = 0, i = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, i += 1) {
      const west = x ? steps[i - 1] : 0, north = y ? steps[i - width] : 0, corner = x && y ? steps[i - width - 1] : 0;
      const guess = clamp(west + north - corner, Math.min(west, north), Math.max(west, north)), off = high[i] * 256 + low[i];
      steps[i] = guess + (off & 1 ? -(off + 1) / 2 : off / 2);
      metres[i] = steps[i] * step;
    }
  }
  const edge = (at: number, axis: 0 | 1) => (view.getFloat64(at * 8, true) - CORNER[axis]) * 1000;
  return { box: [edge(0, 0), edge(1, 1), edge(2, 0), edge(3, 1)], width, height, metres };
}

export async function fetchLand(url: string, signal?: AbortSignal): Promise<Land> {
  const answer = await fetch(url, { signal });
  if (!answer.ok || !answer.body) throw new Error(`No land at ${url}`);
  return readLand(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** How high the ground is at a spot, between its four nearest measurements. */
export function heightOf({ box, width, height, metres }: Land, x: number, y: number): number {
  const u = clamp((x - box[0]) / (box[2] - box[0]), 0, 1) * (width - 1), v = clamp((y - box[1]) / (box[3] - box[1]), 0, 1) * (height - 1);
  const i = Math.floor(u), j = Math.floor(v), at = (a: number, b: number) => metres[Math.min(b, height - 1) * width + Math.min(a, width - 1)];
  return mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j);
}

/** 1 in the middle of a patch, falling to 0 at its edges, so a finer patch melts into the ground around it. */
export function inside({ box }: Land, x: number, y: number): number {
  const u = (x - box[0]) / (box[2] - box[0]), v = (y - box[1]) / (box[3] - box[1]);
  return smooth(Math.min(u, 1 - u, v, 1 - v) / 0.24);
}

/** The same patch at half the size, for drawing it from further away. */
export function halve(width: number, height: number, metres: Float32Array): [number, number, Float32Array] {
  const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1), out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = Math.min(y * 2, height - 1) * width, b = Math.min(y * 2 + 1, height - 1) * width, l = Math.min(x * 2, width - 1), r = Math.min(x * 2 + 1, width - 1);
      out[y * w + x] = (metres[a + l] + metres[a + r] + metres[b + l] + metres[b + r]) / 4;
    }
  }
  return [w, h, out];
}
