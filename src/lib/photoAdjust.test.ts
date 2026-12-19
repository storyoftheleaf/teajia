import { describe, expect, it } from 'vitest';
import { adjustFilterValues, applyAdjust, isAdjusted, NO_ADJUST } from './photoAdjust';

describe('photo adjust', () => {
  it('leaves a picture untouched at rest', () => {
    const pixels = new Uint8ClampedArray([10, 120, 240, 255]);
    applyAdjust(pixels, NO_ADJUST);
    expect(Array.from(pixels)).toEqual([10, 120, 240, 255]);
    expect(isAdjusted(NO_ADJUST)).toBe(false);
  });

  it('brightens with Light, warms with Warmth, greys with Colour', () => {
    const lighter = new Uint8ClampedArray([100, 100, 100, 255]);
    applyAdjust(lighter, { ...NO_ADJUST, light: 0.5 });
    expect(lighter[0]).toBeGreaterThan(100);
    const warmer = new Uint8ClampedArray([100, 100, 100, 255]);
    applyAdjust(warmer, { ...NO_ADJUST, warmth: 1 });
    expect(warmer[0]).toBeGreaterThan(warmer[2]);
    const grey = new Uint8ClampedArray([200, 50, 50, 255]);
    applyAdjust(grey, { ...NO_ADJUST, colour: -1.25 });
    expect(Math.abs(grey[0] - grey[1])).toBeLessThan(2);
  });

  it('gives the preview a full 4 by 5 matrix', () => {
    expect(adjustFilterValues({ ...NO_ADJUST, contrast: 0.3 }).split(' ')).toHaveLength(20);
  });
});
