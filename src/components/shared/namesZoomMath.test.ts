import { describe, expect, it } from 'vitest';
import { frameAt, rowHeights, stillCoasting, wheelStep } from './namesZoomMath';

const base = { count: 17, height: 800, open: 150, aim: { y: 210, part: 0.4 } };
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

describe('the movement of the zooming names', () => {
  it('always fills the whole height, at every depth and every row', () => {
    for (let active = 0; active < 17; active += 4) {
      for (let depth = 0; depth <= 1; depth += 0.05) {
        const heights = rowHeights({ ...base, active, depth });
        expect(sum(heights)).toBeCloseTo(800, 3);
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(-1e-6);
      }
    }
  });

  it('only ever grows the open row on the way in, in small even steps', () => {
    let before = rowHeights({ ...base, active: 4, depth: 0 })[4];
    for (let depth = 0.01; depth <= 1.001; depth += 0.01) {
      const now = rowHeights({ ...base, active: 4, depth })[4];
      expect(now).toBeGreaterThanOrEqual(before - 1e-6);
      expect(now - before).toBeLessThan(20);
      before = now;
    }
    expect(before).toBeCloseTo(800, 3);
  });

  it('keeps the point under the pointer where it is', () => {
    const at = (depth: number) => { const h = rowHeights({ ...base, active: 4, depth }); return sum(h.slice(0, 4)) + h[4] * 0.4; };
    for (const depth of [0.15, 0.2, 0.25, 0.3]) expect(at(depth)).toBeCloseTo(210, 0);
  });

  it('shows every part of a scroll, at the deep end as much as at the start', () => {
    for (const depth of [0, 0.3, 0.6, 0.9]) {
      const at = (d: number) => rowHeights({ ...base, active: 4, depth: d })[4];
      expect(at(depth + 0.1) - at(depth)).toBeGreaterThan(40);
    }
  });

  it('comes out by exactly what the same scroll went in, a pinch the same way as a scroll', () => {
    const go = (deltaY: number, ctrlKey = false) => wheelStep({ deltaY, deltaMode: 0, ctrlKey });
    expect(go(-40)).toBeGreaterThan(0);
    expect(go(40)).toBeCloseTo(-go(-40), 9);
    expect(go(-4, true)).toBeGreaterThan(go(-4));
  });

  it('starts on the page and ends as the window', () => {
    const rest = { x: 200, y: 300, w: 700, h: 600 }, full = { x: 0, y: 0, w: 1400, h: 800 };
    expect(frameAt(rest, full, 0)).toEqual(rest);
    expect(frameAt(rest, full, 1)).toEqual(full);
  });

  it('holds a dying flick after coming out, and lets a new push or a long scroll move the page', () => {
    const start = { since: 0, first: 0, at: 0, size: Infinity };
    const dying = stillCoasting(start, 40, 16);
    expect(dying).not.toBeNull();
    expect(stillCoasting(dying, 30, 32)).not.toBeNull();
    expect(stillCoasting(dying, 90, 32)).toBeNull();
    expect(stillCoasting(dying, 30, 400)).toBeNull();
    let flick: ReturnType<typeof stillCoasting> = start;
    for (let time = 16; time < 1500; time += 16) flick = stillCoasting(flick, 60 * 0.96 ** (time / 16), time);
    expect(flick).not.toBeNull();
    let steady: ReturnType<typeof stillCoasting> = start, at = 0;
    while (steady && at < 3000) { at += 16; steady = stillCoasting(steady, 40, at); }
    expect(at).toBeLessThan(800);
  });
});
