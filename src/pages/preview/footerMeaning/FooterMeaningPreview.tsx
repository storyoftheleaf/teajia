// Dev-only build of the home page's closing section ("The house"), round 3:
// the Hanging Scroll Adrian picked. /preview/footer-meaning (desktop), and on a
// phone ?phone=a|b|c for the three ways the scroll could sit in a narrow window.
// Mounted from App.tsx inside the import.meta.env.DEV block only. Throwaway:
// the chosen build moves into HomeV2Page and this folder is deleted.
import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LogoText } from '../../../components/Logos/LogoText';
import { INSTAGRAM_URL } from '../../../lib/siteMeta';
import { STROKE_MAPS } from './strokeMaps';

// The same column edge the home page uses: clear of the desktop rail.
const EDGE = 'px-6 sm:px-10 lg:pl-[calc(var(--teajia-sidebar-w)+4rem)] lg:pr-16';
const BODY = 'font-body text-ui-16 leading-[1.65]';
const META = 'font-sans text-ui-12 leading-[1.5] tracking-[0.02em]';
const DISPLAY = 'font-display font-normal tracking-[0.01em]';

/** Adrian's words (2026-09-22), unchanged. */
const FACETS = [
  { zi: '佳', title: 'Excellence', text: 'The commitment to doing everything we do, well.' },
  { zi: '家', title: 'Home', text: 'The place we live physically and inside of ourselves. Devoted to authenticity.' },
  { zi: '嘉', title: 'Celebration', text: 'The act of sharing, giving and receiving, in reverence.' },
];
const HOME_LINE = 'Teajia is a home for tea. A place to source, study, and share with those who gather around the leaf.';
const JIA_LINE = 'The jiā in Teajia brings together three Chinese characters, each pronounced jiā.';
const MOTTO = 'Honor the past. Live in the present. Create for the future.';

type Layout = 'desk' | 'a' | 'b' | 'c';

/* ── Paper, silk and light, all drawn in code ─────────────────────────── */
const svgUrl = (body: string, w: number, h: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`)}")`;
const noise = (id: string, turb: string, matrix: string, extra = '') =>
  `<filter id='${id}' x='0' y='0' width='100%' height='100%'>${turb}${extra}<feColorMatrix values='${matrix}'/></filter><rect width='100%' height='100%' filter='url(#${id})'/>`;
// Fine tooth of the sheet.
const PAPER_GRAIN = svgUrl(noise('g', `<feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/>`, '0 0 0 0 .34  0 0 0 0 .24  0 0 0 0 .12  0 0 0 1.5 -.56'), 300, 300);
// Short strands lying in the pulp, in three directions so the sheet has no weave.
const strands = (seed: number, f: string, rgb: string, cut: string, turn: number, size: number) =>
  `<filter id='s' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.012' numOctaves='2' seed='${seed + 7}' result='w'/><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='2' seed='${seed}'/><feDisplacementMap in2='w' scale='26' xChannelSelector='R' yChannelSelector='G'/><feColorMatrix values='0 0 0 0 ${rgb.split(' ')[0]}  0 0 0 0 ${rgb.split(' ')[1]}  0 0 0 0 ${rgb.split(' ')[2]}  ${cut}'/></filter><rect x='-50%' y='-50%' width='200%' height='200%' filter='url(#s)' transform='rotate(${turn} ${size / 2} ${size / 2})'/>`;
const PAPER_FIBRE_DARK = svgUrl(strands(3, '.016 .62', '.36 .25 .12', '0 0 0 13 -8.3', 0, 620) + strands(21, '.014 .7', '.36 .25 .12', '0 0 0 13 -8.5', 58, 620).replace(/id='s'/, "id='t'").replace('url(#s)', 'url(#t)'), 620, 620);
const PAPER_FIBRE_PALE = svgUrl(strands(12, '.013 .6', '1 .98 .9', '0 0 0 13 -8.1', -34, 540) + strands(31, '.012 .66', '1 .98 .9', '0 0 0 13 -8.3', 81, 540).replace(/id='s'/, "id='t'").replace('url(#s)', 'url(#t)'), 540, 540);
// Creases where the sheet was once handled, and slow unevenness in its colour.
const PAPER_VEIN = svgUrl(noise('v', `<feTurbulence type='turbulence' baseFrequency='.011' numOctaves='3' seed='8' stitchTiles='stitch'/>`, '0 0 0 0 .3  0 0 0 0 .2  0 0 0 0 .1  -16 0 0 0 .62'), 720, 720);
const PAPER_MOTTLE = svgUrl(noise('m', `<feTurbulence type='fractalNoise' baseFrequency='.005' numOctaves='3' seed='5' stitchTiles='stitch'/>`, '0 0 0 0 .42  0 0 0 0 .3  0 0 0 0 .14  0 0 0 2.2 -.92'), 800, 800);

// Silk damask: a small flower and a vine, half-dropped, used as a mask over gold.
const petals = (cx: number, cy: number) => [0, 60, 120, 180, 240, 300]
  .map(a => `<path transform='translate(${cx} ${cy}) rotate(${a})' d='M0-3C5-8 5-14 0-17C-5-14-5-8 0-3Z'/>`).join('') + `<circle cx='${cx}' cy='${cy}' r='2.4' fill='white'/>`;
const vine = (x: number, y: number) => `<path d='M${x} ${y}c-9 6-10 15-2 22s9 15 1 22M${x - 6} ${y + 12}c-6-1-10 2-11 7c6 1 10-2 11-7ZM${x + 3} ${y + 33}c6-2 11 0 13 5c-6 2-11 0-13-5Z'/>`;
const DAMASK = svgUrl(`<g fill='none' stroke='white' stroke-width='1.25' stroke-linecap='round'>${petals(20, 24)}${vine(20, 46)}${petals(56, 78)}${vine(56, 100)}${vine(56, -8)}</g>`, 72, 108);
const SILK_WEAVE = svgUrl(noise('w', `<feTurbulence type='fractalNoise' baseFrequency='.9 .08' numOctaves='2' stitchTiles='stitch'/>`, '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.6 -.55'), 200, 200);
const WALL_GRAIN = svgUrl(noise('n', `<feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/>`, '0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .85  0 0 0 .6 0'), 240, 240);

const CSS = `
.fm-root { --fm-night: color-mix(in srgb, var(--tea-bg) 52%, black);
  /* Local to this preview: the sheet, its shaded side, sumi ink and the brown the small type is set in. */
  --fm-paper: rgb(238 229 207); --fm-paper-lo: rgb(214 200 170); --fm-sumi: rgb(22 16 11); --fm-sumi-soft: rgb(66 50 34);
  --fm-silk: color-mix(in srgb, rgb(var(--tea-gold-rgb)) 58%, rgb(58 40 18));
  --fm-wood: color-mix(in srgb, rgb(var(--tea-gold-rgb)) 14%, rgb(24 15 8));
  --fm-spot-y: 30%; --fm-spot-a: 0; --fm-pos: 0; }
.fm-wall { position: relative; background: var(--fm-night); }
.fm-grain { position: absolute; inset: 0; pointer-events: none; background-image: ${WALL_GRAIN}; opacity: .06; }
.fm-rule { display: block; height: 1px; background: var(--tea-keyline); }

/* Lines that rise in once, when their block comes into view. */
.fm-rise > * { opacity: 0; transform: translateY(.45em); transition: opacity 1.1s ease, transform 1.3s cubic-bezier(.2,.7,.2,1); }
.fm-rise.fm-in > * { opacity: 1; transform: none; }

/* ── The hanging scroll ── */
.fm-hang { position: relative; --fm-side: 34px;
  background: var(--fm-silk);
  box-shadow: 0 50px 110px 10px rgb(0 0 0 / .62), -26px 30px 60px rgb(0 0 0 / .42), 0 0 0 1px rgb(0 0 0 / .35); }
.fm-silk, .fm-silk::before, .fm-silk::after { position: absolute; inset: 0; pointer-events: none; content: ''; }
.fm-silk::before { background: rgb(var(--tea-gold-lt-rgb)); opacity: .6; -webkit-mask-image: ${DAMASK}; mask-image: ${DAMASK}; -webkit-mask-size: 54px 81px; mask-size: 54px 81px; }
.fm-silk::after { background-image: ${SILK_WEAVE}, linear-gradient(to bottom, transparent 30%, rgb(0 0 0 / .4)); mix-blend-mode: multiply; opacity: .55; }
.fm-sheet { position: absolute; inset: 0 var(--fm-side); overflow: hidden;
  background: linear-gradient(to right, var(--fm-paper-lo), var(--fm-paper) 9%, var(--fm-paper) 88%, var(--fm-paper-lo));
  box-shadow: 0 0 0 1px rgb(40 26 10 / .55), 0 0 0 3px color-mix(in srgb, rgb(var(--tea-gold-lt-rgb)) 62%, rgb(60 42 18)), 0 0 0 4px rgb(40 26 10 / .5); }
.fm-tex, .fm-tex i { position: absolute; inset: 0; pointer-events: none; display: block; }
.fm-tex i:nth-child(1) { background-image: ${PAPER_MOTTLE}; mix-blend-mode: multiply; opacity: .5; }
.fm-tex i:nth-child(2) { background-image: ${PAPER_VEIN}; mix-blend-mode: multiply; opacity: .2; }
.fm-tex i:nth-child(3) { background-image: ${PAPER_FIBRE_DARK}; mix-blend-mode: multiply; opacity: .42; }
.fm-tex i:nth-child(4) { background-image: ${PAPER_FIBRE_PALE}; opacity: .55; }
.fm-tex i:nth-child(5) { background-image: ${PAPER_GRAIN}; mix-blend-mode: multiply; opacity: .5; }
/* Gallery light: falls from above, and the sheet is a little brighter around the character being lit. */
.fm-light, .fm-dim { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: multiply; }
.fm-light { background: linear-gradient(to bottom, transparent, rgb(120 92 56 / .08) 45%, rgb(76 54 30 / .36)); }
.fm-dim { background: rgb(140 112 76 / .3);
  -webkit-mask-image: radial-gradient(130% var(--fm-spot-r, 21vh) at 50% var(--fm-spot-y), rgb(0 0 0 / calc(1 - var(--fm-spot-a))) 20%, black 100%);
  mask-image: radial-gradient(130% var(--fm-spot-r, 21vh) at 50% var(--fm-spot-y), rgb(0 0 0 / calc(1 - var(--fm-spot-a))) 20%, black 100%); }
.fm-band { position: absolute; left: 0; right: 0; height: var(--fm-band, 56px); background: var(--fm-silk); box-shadow: 0 1px 0 rgb(0 0 0 / .5), 0 -1px 0 rgb(0 0 0 / .5); }
.fm-rod { position: absolute; left: -14px; right: -14px; height: 13px; border-radius: 7px;
  background: linear-gradient(to bottom, color-mix(in srgb, var(--fm-wood) 70%, rgb(var(--tea-gold-rgb))), var(--fm-wood) 45%, rgb(8 5 3));
  box-shadow: 0 10px 22px rgb(0 0 0 / .6); }
.fm-rod::before, .fm-rod::after { content: ''; position: absolute; top: -2px; width: 9px; height: 17px; border-radius: 3px;
  background: linear-gradient(to bottom, rgb(var(--tea-gold-rgb)), color-mix(in srgb, rgb(var(--tea-gold-rgb)) 40%, black)); }
.fm-rod::before { left: 0; } .fm-rod::after { right: 0; }
.fm-cord { position: absolute; top: -78px; height: 78px; width: 2px; background: color-mix(in srgb, rgb(var(--tea-gold-rgb)) 60%, rgb(20 12 6)); }

/* The characters: live text for readers, drawn stroke by stroke on a canvas. */
.fm-zi { position: relative; display: block; width: 1em; height: 1em; line-height: 1; font-family: 'Ma Shan Zheng', cursive; color: var(--fm-sumi); }
.fm-zi canvas { position: absolute; left: -.15em; top: -.15em; width: 1.3em; height: 1.3em; pointer-events: none; }
.fm-zi .fm-inkc { mix-blend-mode: multiply; }
.fm-zi .fm-glow { filter: blur(.022em); opacity: .95; }

/* A meaning arrives while its character is being lit. */
.fm-mean > * { opacity: 0; transform: translateY(18px); transition: opacity .9s ease, transform 1.2s cubic-bezier(.2,.7,.2,1); }
.fm-mean[data-on='true'] > * { opacity: 1; transform: none; }
.fm-mean[data-on='true'] > *:nth-child(2) { transition-delay: .28s; }
.fm-mean h3 { transition: color 1.2s ease, opacity .9s ease, transform 1.2s cubic-bezier(.2,.7,.2,1); }
.fm-motto-line { opacity: 0; transform: translateY(10px); transition: opacity 1.4s ease, transform 1.6s ease; }
[data-motto='true'] .fm-motto-line { opacity: 1; transform: none; }

/* ── Desktop: sticky stage, the scroll right of centre, words to its left ── */
.fm-track { position: relative; height: 430vh; }
.fm-stage { position: sticky; top: 0; height: 100vh; }
.fm-stage-light { position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(52% 70% at 72% 0%, rgb(var(--tea-gold-rgb) / .2), transparent 72%); }
.fm-desk { --fm-w: clamp(340px, 54vh, 540px); --fm-right: clamp(40px, 9vw, 170px); }
.fm-desk .fm-hang { position: absolute; top: -16vh; bottom: -30vh; right: var(--fm-right); width: var(--fm-w); --fm-side: clamp(26px, 3.6vh, 38px); }
.fm-desk .fm-zi { position: absolute; left: 50%; margin-left: -.5em; font-size: clamp(190px, 27.5vh, 300px); }
.fm-desk .fm-mean { position: absolute; right: calc(var(--fm-right) + var(--fm-w) + clamp(36px, 4vw, 72px)); width: min(23vw, 330px); transform: translateY(-50%); text-align: right; }
.fm-desk .fm-mean[data-now='false'] h3 { color: var(--tea-text-sec); }

/* ── Phone a: the whole scroll in the column, words on the paper ── */
.fm-pa .fm-hang { margin: 0 24px; --fm-side: 11px; --fm-band: 40px; --fm-spot-r: 240px; }
.fm-pa .fm-zi { font-size: 208px; margin-left: auto; margin-right: 2px; }
.fm-pa .fm-mean h3 { color: var(--fm-sumi); }
.fm-pa .fm-mean p { color: var(--fm-sumi-soft); }

/* ── Phone b: one character at a time under the light, its meaning beneath on the dark ── */
.fm-pb .fm-track { height: 470svh; }
.fm-pb .fm-stage { height: 100svh; overflow: hidden; }
.fm-pb .fm-window { position: absolute; top: 0; left: 50%; width: 286px; margin-left: -143px; height: 61svh;
  -webkit-mask-image: linear-gradient(to bottom, black 62%, transparent 99%); mask-image: linear-gradient(to bottom, black 62%, transparent 99%); }
.fm-pb .fm-hang { position: absolute; left: 0; right: 0; top: 9px; height: 190svh; --fm-side: 13px; --fm-band: 30px; --fm-spot-r: 24svh; box-shadow: none;
  transform: translate3d(0, calc(var(--fm-pos) * -50svh), 0); will-change: transform; }
.fm-pb .fm-zi { position: absolute; left: 50%; margin-left: -.5em; font-size: min(236px, 30svh); }
.fm-pb .fm-means { position: absolute; left: 24px; right: 24px; top: 62svh; display: grid; }
.fm-pb .fm-mean { grid-area: 1 / 1; }
.fm-pb .fm-mean:not([data-on='true']) > * { transition-duration: .45s; transform: translateY(-10px); }

/* ── Phone c: a narrow scroll down the right edge, the meanings large on the dark ── */
.fm-pc .fm-track { height: 420svh; }
.fm-pc .fm-stage { height: 100svh; }
.fm-pc .fm-hang { position: absolute; top: 5svh; bottom: -16svh; right: 16px; width: 126px; --fm-side: 9px; --fm-band: 26px; --fm-spot-r: 13svh;
  box-shadow: 0 30px 60px rgb(0 0 0 / .6), -14px 16px 34px rgb(0 0 0 / .4); }
.fm-pc .fm-zi { position: absolute; left: 50%; margin-left: -.5em; font-size: 98px; }
.fm-pc .fm-mean { position: absolute; left: 24px; right: 164px; transform: translateY(-50%); }
.fm-pc .fm-mean[data-now='false'] h3 { color: var(--tea-text-sec); }

.fm-still .fm-track { height: auto; }
.fm-still .fm-stage { position: relative; }
@media (prefers-reduced-motion: reduce) {
  .fm-rise > *, .fm-mean > *, .fm-motto-line { opacity: 1 !important; transform: none !important; transition: none !important; }
}
`;

/* ── Stroke-by-stroke ink ─────────────────────────────────────────────── */
const MAP_N = 256;
const SIDE = 1.3; // the canvas is 1.3em square, the glyph's em box starts .15em in
const maps: Record<string, Promise<Uint16Array>> = {};
/** When the brush reaches each pixel of a character (0..65534), 65535 where there is no ink. */
function strokeMap(zi: string): Promise<Uint16Array> {
  maps[zi] ??= new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = MAP_N;
      const cx = c.getContext('2d', { willReadFrequently: true })!;
      cx.drawImage(img, 0, 0);
      const d = cx.getImageData(0, 0, MAP_N, MAP_N).data;
      const out = new Uint16Array(MAP_N * MAP_N);
      for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 2] ? Math.min(65534, (d[i * 4] << 8) | d[i * 4 + 1]) : 65535;
      resolve(out);
    };
    img.src = STROKE_MAPS[zi];
  });
  return maps[zi];
}

const painters = new WeakMap<Element, (lit: number) => void>();
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** One character. Unlit it is a pale wash on the paper; `lit` 0..1 runs the brush through its strokes in order,
 *  each one glowing warm as it is laid and settling to black. */
const InkZi: React.FC<{ zi: string; index: number; style?: React.CSSProperties }> = ({ zi, index, style }) => {
  const host = useRef<HTMLSpanElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = host.current, ink = inkRef.current, glow = glowRef.current;
    if (!el || !ink || !glow) return;
    let map: Uint16Array | null = null;
    let lit = 0;
    let dead = false;
    const small = document.createElement('canvas');
    small.width = small.height = glow.width = glow.height = MAP_N;
    const sx = small.getContext('2d')!;
    const gx = glow.getContext('2d')!;
    const frame = sx.createImageData(MAP_N, MAP_N);
    const halo = gx.createImageData(MAP_N, MAP_N);
    const css = getComputedStyle(el);
    const rgb = (v: string, fallback: number[]) => { const n = v.match(/[\d.]+/g)?.slice(0, 3).map(Number); return n?.length === 3 ? n : fallback; };
    const sumi = rgb(css.getPropertyValue('--fm-sumi'), [22, 16, 11]);
    const ember = rgb(css.getPropertyValue('--tea-gold-rgb'), [176, 141, 87]);
    const flare = rgb(css.getPropertyValue('--tea-gold-lt-rgb'), [212, 184, 150]);
    const WASH = 0.115;
    const paint = () => {
      if (!map || dead) return;
      const size = Math.min(1000, Math.round(el.getBoundingClientRect().width * SIDE * Math.min(3, window.devicePixelRatio || 1)));
      if (size < 8) return;
      if (ink.width !== size) ink.width = ink.height = size;
      // The brush overruns the end a little so the last stroke also cools.
      const p = lit * 1.09;
      const f = frame.data, h = halo.data;
      for (let i = 0; i < map.length; i++) {
        const o = i * 4;
        if (map[i] === 65535) { f[o + 3] = 0; h[o + 3] = 0; continue; }
        const dt = p - map[i] / 65535;
        const on = clamp(dt * 55);
        const warm = on * (1 - clamp((dt - 0.012) * 13));
        f[o] = sumi[0] + (ember[0] - sumi[0]) * warm * 0.9;
        f[o + 1] = sumi[1] + (ember[1] - sumi[1]) * warm * 0.9;
        f[o + 2] = sumi[2] + (ember[2] - sumi[2]) * warm * 0.9;
        f[o + 3] = 255 * (WASH + (0.97 - WASH) * on);
        h[o] = flare[0]; h[o + 1] = flare[1]; h[o + 2] = flare[2];
        h[o + 3] = 255 * warm * warm;
      }
      sx.putImageData(frame, 0, 0);
      gx.putImageData(halo, 0, 0);
      const cx = ink.getContext('2d')!;
      cx.globalCompositeOperation = 'source-over';
      cx.clearRect(0, 0, size, size);
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(small, 0, 0, size, size);
      // Keep only the glyph itself, cut at full sharpness from the live font.
      const em = size / SIDE;
      cx.globalCompositeOperation = 'destination-in';
      cx.font = `${em}px 'Ma Shan Zheng'`;
      cx.textBaseline = 'alphabetic';
      cx.fillText(zi, 0.15 * em, 1.01 * em);
    };
    painters.set(el, v => { if (Math.abs(v - lit) > 0.0004 || v === 0 || v === 1) { lit = v; paint(); } });
    Promise.all([strokeMap(zi), document.fonts.load(`100px 'Ma Shan Zheng'`, zi)]).then(([m]) => { map = m; paint(); });
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => { dead = true; ro.disconnect(); painters.delete(el); };
  }, [zi]);
  return (
    <span ref={host} lang="zh" className="fm-zi" data-zi={index} style={style}>
      <span className="sr-only">{zi}</span>
      <canvas ref={inkRef} aria-hidden className="fm-inkc" />
      <canvas ref={glowRef} aria-hidden className="fm-glow" />
    </span>
  );
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

// Where in the sticky track each character is lit, and (phone b) where the paper travels on to the next.
const SPANS: Record<Layout, number[][]> = {
  desk: [[0.04, 0.3], [0.36, 0.62], [0.68, 0.93]],
  c: [[0.04, 0.3], [0.36, 0.62], [0.68, 0.93]],
  b: [[0.03, 0.25], [0.38, 0.6], [0.73, 0.95]],
  a: [],
};
const smooth = (v: number) => v * v * (3 - 2 * v);

/** Lights the three characters from the scroll position. Each follows the scroll but never faster than a calm hand
 *  would write it, so a flick of the wheel still shows the strokes being laid. */
function useLighting(root: React.RefObject<HTMLDivElement | null>, layout: Layout, reduced: boolean) {
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const zis = Array.from(host.querySelectorAll<HTMLElement>('[data-zi]'));
    const means = Array.from(host.querySelectorAll<HTMLElement>('[data-mean]'));
    const track = host.querySelector<HTMLElement>('.fm-track');
    const sheet = host.querySelector<HTMLElement>('.fm-sheet');
    const cur = zis.map(() => 0);
    const said = new Map<string, string>();
    const say = (el: HTMLElement, key: string, name: string, v: string) => { if (said.get(key) !== v) { said.set(key, v); el.setAttribute(name, v); } };
    const apply = (want: number[], pos: number, motto: boolean) => {
      zis.forEach((el, i) => painters.get(el)?.(cur[i]));
      const now = want[2] > 0.02 ? 2 : want[1] > 0.02 ? 1 : 0;
      means.forEach(el => {
        const i = Number(el.dataset.mean);
        const on = want[i] > 0.03 && (layout !== 'b' || Math.round(pos) === i);
        say(el, `on${i}`, 'data-on', String(on));
        say(el, `now${i}`, 'data-now', String(i === now));
      });
      say(host, 'motto', 'data-motto', String(motto));
      if (sheet && zis.length === 3) {
        // The brighter patch of paper moves on as soon as the next character starts.
        const f = clamp(cur[1] * 5) + clamp(cur[2] * 5);
        const top = sheet.getBoundingClientRect().top;
        const mid = zis.map(z => { const r = z.getBoundingClientRect(); return r.top + r.height / 2 - top; });
        const y = f <= 1 ? mid[0] + (mid[1] - mid[0]) * smooth(f) : mid[1] + (mid[2] - mid[1]) * smooth(f - 1);
        host.style.setProperty('--fm-spot-y', `${y.toFixed(1)}px`);
        host.style.setProperty('--fm-spot-a', clamp(cur[0] * 5).toFixed(3));
      }
    };
    if (reduced) {
      cur.fill(1);
      const t = window.setTimeout(() => apply([1, 1, 1], 0, true), 0);
      const t2 = window.setTimeout(() => apply([1, 1, 1], 0, true), 600);
      return () => { clearTimeout(t); clearTimeout(t2); };
    }
    const targets = (): { want: number[]; pos: number; motto: boolean } => {
      const vh = window.innerHeight;
      if (layout === 'a' || !track) {
        const want = zis.map(z => clamp((vh * 0.8 - z.getBoundingClientRect().top) / (vh * 0.5)));
        return { want, pos: 0, motto: want[2] >= 1 };
      }
      const r = track.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - vh));
      const spans = SPANS[layout];
      const want = spans.map(([a, b]) => clamp((p - a) / (b - a)));
      let pos = 0;
      if (layout === 'b') pos = smooth(clamp((p - 0.265) / 0.105)) + smooth(clamp((p - 0.615) / 0.105));
      return { want, pos, motto: p > 0.955 };
    };
    let raf = 0;
    let last = performance.now();
    let seen = false;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { want, pos, motto } = targets();
      cur.forEach((c, i) => { cur[i] = c + clamp(want[i] - c, -dt * 0.62, dt * 0.62); });
      host.style.setProperty('--fm-pos', pos.toFixed(4));
      apply(want, pos, motto);
      if (seen) raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (seen) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }, { rootMargin: '20% 0px' });
    io.observe(host);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [root, layout, reduced]);
}

/** Adds `fm-in` to a block the first time it is seen. */
const Rise: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`fm-rise ${seen ? 'fm-in' : ''} ${className}`}>{children}</div>;
};

/** The mounted scroll: silk border, the sheet with its fibres and light, and whatever is brushed on it. */
const Hanging: React.FC<{ top?: boolean; bottom?: boolean; cords?: boolean; className?: string; children: React.ReactNode }> = ({ top = true, bottom = true, cords = false, className = '', children }) => (
  <div className={`fm-hang ${className}`}>
    <span aria-hidden className="fm-silk" />
    <div className="fm-sheet" style={{ top: top ? 'var(--fm-band, 56px)' : 0, bottom: bottom ? 'var(--fm-band, 56px)' : 0 }}>
      <span aria-hidden className="fm-tex"><i /><i /><i /><i /><i /></span>
      <span aria-hidden className="fm-dim" />
      <span aria-hidden className="fm-light" />
    </div>
    {top && <span aria-hidden className="fm-rod" style={{ top: -6 }} />}
    {top && cords && <><span aria-hidden className="fm-cord" style={{ left: 18 }} /><span aria-hidden className="fm-cord" style={{ right: 18 }} /></>}
    {bottom && <span aria-hidden className="fm-rod" style={{ bottom: -7, height: 16 }} />}
    {children}
  </div>
);

const Dictionary: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={className}>
    <p className={`${BODY} italic tracking-[0.05em] text-tea-text-sec`}>
      <span className="not-italic font-semibold text-tea-text">tea</span> · leaf and water
    </p>
    <p className={`${BODY} italic tracking-[0.05em] text-tea-text-sec`}>
      <span className="not-italic font-semibold text-tea-text">jiā</span> · one sound, three pillars…
    </p>
  </div>
);

/** The house, upper left: the mark, what it is, and the entry for its two halves. */
const House: React.FC<{ className?: string; logo?: string }> = ({ className = '', logo = 'h-[60px]' }) => (
  <div className={className}>
    <LogoText size="panel" color="var(--tea-text)" className={`${logo} w-auto`} />
    <p className={`${BODY} mt-7 text-tea-text`}>{HOME_LINE}</p>
    <Dictionary className="mt-6" />
    <p className={`${META} mt-3 text-tea-text-sec`}>{JIA_LINE}</p>
  </div>
);

const Meaning: React.FC<{ index: number; title: number; className?: string; style?: React.CSSProperties; line?: string }> = ({ index, title, className = '', style, line = `${BODY} text-tea-text-sec` }) => (
  <div className={`fm-mean ${className}`} data-mean={index} data-on="false" data-now="false" style={style}>
    <h3 className={`${DISPLAY} leading-[1.02] text-tea-text`} style={{ fontSize: title }}>{FACETS[index].title}</h3>
    <p className={`${line} mt-3`}>{FACETS[index].text}</p>
  </div>
);

const LINK = 'py-2 hover:text-tea-text transition-colors focus-visible:text-tea-gold';
const QUIET = 'inline-block py-3 -my-3 text-tea-text-sec hover:text-tea-text transition-colors duration-300';

/** The exhale after the piece: the invitation on the left, the six links on the right. */
const QuietEnding: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`${EDGE} relative pb-nav-gap-lg ${className}`}>
    <span aria-hidden className="fm-rule w-full" />
    <div className="grid grid-cols-1 gap-y-14 pt-12 lg:grid-cols-12 lg:gap-x-10 lg:pt-16 lg:pb-10">
      <div className="lg:col-span-5">
        <p className={`${META} text-tea-text-sec`}>stay connected</p>
        <p className={`${DISPLAY} italic mt-2 leading-[1.1] text-tea-text`} style={{ fontSize: 'clamp(28px, 2.6vw, 38px)' }}>it&apos;s nothing without you</p>
        <form onSubmit={e => e.preventDefault()} className="relative mt-8 max-w-[380px]">
          <input
            type="email"
            placeholder="your email"
            aria-label="Email address"
            className="font-display w-full bg-transparent text-base tracking-[0.04em] text-tea-text outline-none pb-2.5 pr-12 placeholder:italic placeholder:text-tea-text-dim border-0 border-b border-tea-border rounded-none focus:border-tea-gold"
          />
          <button type="submit" aria-label="Subscribe" className="tap-target absolute right-0 bottom-1 font-display italic text-ui-12 text-tea-text-sec hover:text-tea-gold transition-colors bg-transparent border-0 cursor-pointer">
            join
          </button>
        </form>
        <p className={`${META} mt-6 text-tea-text-sec`}>
          <Link to="/signup" className={QUIET}>Create an account</Link>
          {' · '}
          <Link to="/signin" className={QUIET}>Sign in</Link>
        </p>
      </div>
      <nav aria-label="More from Teajia" className={`${META} text-tea-text-sec grid grid-cols-2 content-end gap-x-6 gap-y-1 lg:col-span-5 lg:col-start-8 lg:grid-cols-3`}>
        <Link to="/events" className={LINK}>tables</Link>
        <Link to="/people" className={LINK}>people</Link>
        <Link to="/tea-houses" className={LINK}>tea spaces</Link>
        <Link to="/about" className={LINK}>about</Link>
        <a href={INSTAGRAM_URL} className={LINK}>instagram</a>
        <a href="mailto:hello@teajia.com" className={LINK}>contact</a>
      </nav>
    </div>
  </div>
);

const PhoneMotto: React.FC<{ className?: string }> = ({ className = '' }) => (
  <Rise className={`${EDGE} ${className}`}>
    <p className={`${DISPLAY} italic leading-[1.25] text-tea-text`} style={{ fontSize: 30 }}>{MOTTO}</p>
  </Rise>
);

/* ── Desktop ── the characters sit at 18, 47.5 and 77 percent of the window. */
const DESK_Y = [18, 47.5, 77];
const Desktop: React.FC = () => (
  <div className="fm-desk">
    <div className="fm-track">
      <div className="fm-stage">
        <div aria-hidden className="fm-stage-light" />
        <Hanging>
          {FACETS.map((c, i) => <InkZi key={c.zi} zi={c.zi} index={i} style={{ top: `calc(16vh + ${DESK_Y[i]}vh - .5em)` }} />)}
        </Hanging>
        <House className={`${EDGE} absolute left-0 top-[7vh] box-content w-[min(20vw,290px)] !pr-0`} logo="h-[64px]" />
        {FACETS.map((c, i) => <Meaning key={c.zi} index={i} title={64} style={{ top: `${DESK_Y[i]}vh` }} line="font-body text-ui-18 leading-[1.55] text-tea-text-sec" />)}
        <p className={`${EDGE} ${DISPLAY} fm-motto-line absolute bottom-[5vh] left-0 italic text-tea-text`} style={{ fontSize: 26 }}>{MOTTO}</p>
      </div>
    </div>
    <QuietEnding className="pt-[38vh]" />
  </div>
);

/* ── Phone a ── */
const PhoneA: React.FC = () => (
  <div className="fm-pa">
    <House className={`${EDGE} pt-20 pb-[150px]`} logo="h-[64px]" />
    <Hanging cords>
      <div className="relative px-[30px] pb-[70px] pt-[86px]">
        {FACETS.map((c, i) => (
          <div key={c.zi} className={i ? 'mt-[96px]' : ''}>
            <InkZi zi={c.zi} index={i} />
            <Meaning index={i} title={44} className="mt-1" line="font-body text-ui-18 leading-[1.5] max-w-[22ch]" />
          </div>
        ))}
      </div>
    </Hanging>
    <PhoneMotto className="pt-28 pb-24" />
    <QuietEnding />
  </div>
);

/* ── Phone b ── */
const PhoneB: React.FC = () => (
  <div className="fm-pb">
    <House className={`${EDGE} pt-20 pb-20`} logo="h-[64px]" />
    <div className="fm-track">
      <div className="fm-stage">
        <div className="fm-window">
          <Hanging bottom={false}>
            {FACETS.map((c, i) => <InkZi key={c.zi} zi={c.zi} index={i} style={{ top: `calc(${30 + i * 50}svh - .5em)` }} />)}
          </Hanging>
        </div>
        <div className="fm-means">
          {FACETS.map((c, i) => <Meaning key={c.zi} index={i} title={54} line="font-body text-ui-18 leading-[1.5] text-tea-text-sec max-w-[26ch]" />)}
        </div>
      </div>
    </div>
    <PhoneMotto className="pt-24 pb-24" />
    <QuietEnding />
  </div>
);

/* ── Phone c ── */
const C_Y = [20, 46, 72];
const PhoneC: React.FC = () => (
  <div className="fm-pc">
    <House className={`${EDGE} pt-20 pb-24`} logo="h-[64px]" />
    <div className="fm-track">
      <div className="fm-stage">
        <Hanging>
          {FACETS.map((c, i) => <InkZi key={c.zi} zi={c.zi} index={i} style={{ top: `calc(${C_Y[i] - 5}svh - .5em)` }} />)}
        </Hanging>
        {FACETS.map((c, i) => <Meaning key={c.zi} index={i} title={40} style={{ top: `${C_Y[i]}svh` }} line="font-body text-ui-16 leading-[1.5] text-tea-text-sec" />)}
      </div>
    </div>
    <PhoneMotto className="pt-[26svh] pb-24" />
    <QuietEnding />
  </div>
);

const FooterMeaningPreview: React.FC = () => {
  const [params] = useSearchParams();
  const reduced = useReducedMotion();
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const phone = params.get('phone');
  // Phone b shows one meaning at a time, which needs the scroll to drive it; with motion reduced it falls back to a.
  const layout: Layout = wide ? 'desk' : phone === 'a' || phone === 'c' ? phone : reduced ? 'a' : 'b';
  const root = useRef<HTMLDivElement>(null);
  useLighting(root, layout, reduced);
  return (
    // The app's page padding is undone so the section runs edge to edge, as it does on the home page.
    <div className="fm-root min-h-screen bg-tea-bg lining-nums -mx-4 md:-mx-6 lg:-mr-10 lg:ml-[calc(-1*var(--teajia-sidebar-w)-2.5rem)]">
      <style>{CSS}</style>
      <section aria-label="The house" data-look="3" data-layout={layout}>
        <div ref={root} key={layout} className={`fm-wall ${reduced ? 'fm-still' : ''}`} style={{ overflow: 'clip' }}>
          {layout === 'desk' ? <Desktop /> : layout === 'a' ? <PhoneA /> : layout === 'c' ? <PhoneC /> : <PhoneB />}
          <div aria-hidden className="fm-grain z-20" />
        </div>
      </section>
    </div>
  );
};

export default FooterMeaningPreview;
