import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import jsQR from 'jsqr';
import { TeaTag } from './SampleLabelSheet';
import { teaTagShortUrl } from '../lib/teaTagUrl';

const SCALE = 8;
const QUIET = 4;

/** Paints the tag's QR (an SVG path of whole squares) as pixels, with the
 *  quiet zone a printed tag has around it, and reads it the way a phone does. */
function decodeTag(markup: string): { url: string | null; modules: number } {
  const modules = Number(/viewBox="0 0 (\d+) \1"/.exec(markup)?.[1]);
  const d = [...markup.matchAll(/<path[^>]*fill="black"[^>]*d="([^"]+)"/g)].map(match => match[1]).join('');
  const side = (modules + QUIET * 2) * SCALE;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  const paint = (x: number, y: number) => {
    for (let dy = 0; dy < SCALE; dy += 1) for (let dx = 0; dx < SCALE; dx += 1) {
      const at = (((y + QUIET) * SCALE + dy) * side + (x + QUIET) * SCALE + dx) * 4;
      pixels[at] = pixels[at + 1] = pixels[at + 2] = 0;
    }
  };
  // Each run is "M<x> <y>h<width>v1H<x>z" (or "M<x>,<y> h..."): one row of dark squares.
  for (const run of d.matchAll(/M(\d+)[ ,](\d+) ?h(\d+)v1H\d+z/g)) {
    const [x, y, width] = run.slice(1).map(Number);
    for (let i = 0; i < width; i += 1) paint(x + i, y);
  }
  return { url: jsQR(pixels, side, side)?.data ?? null, modules };
}

describe('a printed tea tag', () => {
  it.each(['V1T10', 'V22T7', 'V36T104', 'V13O2', 'V99T99999'])('scans to the exact address for %s, in a version 2 QR', code => {
    const markup = renderToStaticMarkup(<TeaTag tea={{ id: 'tea', name: 'Yiwu Gushu 2021', code }} />);
    const { url, modules } = decodeTag(markup);
    expect(url).toBe(`HTTPS://TEAJIA.COM/Q/${code}`);
    expect(url).toBe(teaTagShortUrl(code));
    expect(modules).toBe(25);
  });

  it('prints the code as Curate shows it, and the QR carries the shop V number', () => {
    const markup = renderToStaticMarkup(<TeaTag tea={{ id: 'tea', name: 'Da Hong Pao', code: 'V4T3', shownCode: 'RQ2T3' }} />);
    expect(markup).toContain('RQ2 T3');
    expect(decodeTag(markup).url).toBe('HTTPS://TEAJIA.COM/Q/V4T3');
  });

  it('prints the whole name, never cut', () => {
    const name = "Bulang Mountain Ancient Arbor Raw Pu'er, First Flush Spring Harvest, Stone Pressed 2016";
    expect(renderToStaticMarkup(<TeaTag tea={{ id: 'tea', name, code: 'V22T7' }} />)).toContain(name.replace("'", '&#x27;'));
  });

  it('prints nothing for a tea without a code yet', () => {
    expect(renderToStaticMarkup(<TeaTag tea={{ id: 'tea', name: 'New tea', code: null }} />)).toBe('');
  });
});
