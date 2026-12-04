/**
 * Light and colour for the shared photo editor, the way a phone's own editor
 * offers them: Light, Contrast, Warmth and Colour, each a dial from -1 to 1
 * that rests at 0. One colour matrix does all four, so the editor's preview
 * (an SVG filter) and the saved picture (the same sums on its pixels) match.
 */
export interface PhotoAdjust {
  light: number;
  contrast: number;
  warmth: number;
  colour: number;
}

export const NO_ADJUST: PhotoAdjust = { light: 0, contrast: 0, warmth: 0, colour: 0 };

export const ADJUST_KEYS = ['light', 'contrast', 'warmth', 'colour'] as const;

export function isAdjusted(adjust: PhotoAdjust | null | undefined): adjust is PhotoAdjust {
  return !!adjust && ADJUST_KEYS.some(key => Math.abs(adjust[key] ?? 0) > 0.001);
}

/** Three rows of four (red, green, blue, offset), on colours from 0 to 1. */
type Matrix = number[][];

const multiply = (a: Matrix, b: Matrix): Matrix => a.map(row => [
  row[0] * b[0][0] + row[1] * b[1][0] + row[2] * b[2][0],
  row[0] * b[0][1] + row[1] * b[1][1] + row[2] * b[2][1],
  row[0] * b[0][2] + row[1] * b[1][2] + row[2] * b[2][2],
  row[0] * b[0][3] + row[1] * b[1][3] + row[2] * b[2][3] + row[3],
]);

export function adjustMatrix(adjust: PhotoAdjust): Matrix {
  const light = 2 ** (adjust.light * 0.7);
  const contrast = 1 + adjust.contrast * 0.5;
  const colour = Math.max(0, 1 + adjust.colour * 0.8);
  const warm = adjust.warmth * 0.12;
  const lum = [0.2126, 0.7152, 0.0722];
  const lightM: Matrix = [[light, 0, 0, 0], [0, light, 0, 0], [0, 0, light, 0]];
  const offset = 0.5 * (1 - contrast);
  const contrastM: Matrix = [[contrast, 0, 0, offset], [0, contrast, 0, offset], [0, 0, contrast, offset]];
  const colourM: Matrix = [0, 1, 2].map(row => [0, 1, 2].map(col => lum[col] * (1 - colour) + (row === col ? colour : 0)).concat(0));
  const warmthM: Matrix = [[1 + warm, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1 - warm, 0]];
  return multiply(warmthM, multiply(colourM, multiply(contrastM, lightM)));
}

/** The matrix as an SVG feColorMatrix `values` string, for the live preview. */
export function adjustFilterValues(adjust: PhotoAdjust): string {
  const f = (value: number) => value.toFixed(4);
  // Each row is red, green, blue, alpha, then the offset.
  return adjustMatrix(adjust).map(([r, g, b, offset]) => `${f(r)} ${f(g)} ${f(b)} 0 ${f(offset)}`).concat('0 0 0 1 0').join(' ');
}

/** The same sums on a picture's pixels, for the saved photo. */
export function applyAdjust(data: Uint8ClampedArray, adjust: PhotoAdjust): void {
  const [r, g, b] = adjustMatrix(adjust);
  for (let i = 0; i < data.length; i += 4) {
    const red = data[i], green = data[i + 1], blue = data[i + 2];
    data[i] = red * r[0] + green * r[1] + blue * r[2] + r[3] * 255;
    data[i + 1] = red * g[0] + green * g[1] + blue * g[2] + g[3] * 255;
    data[i + 2] = red * b[0] + green * b[1] + blue * b[2] + b[3] * 255;
  }
}
