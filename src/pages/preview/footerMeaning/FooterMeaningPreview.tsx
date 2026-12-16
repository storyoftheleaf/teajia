// Dev-only build of the home page's closing section ("The house"), round 5:
// the Hanging Scroll as a photograph, narrow and tall. The sheet, its brocade and
// its rollers are photographs in /public/home/scroll; the ink is the photograph's
// own, laid back over an unlit copy in stroke order. /preview/footer-meaning.
// Desktop: the house stays upper left, the scroll hangs right of centre, and each
// meaning arrives at the foot of the left column as its character is lit. Phone:
// the whole scroll stays in view and each meaning is written on the paper beside
// its character. Mounted from App.tsx inside the import.meta.env.DEV block only.
// Throwaway: the chosen build moves into HomeV2Page and this folder is deleted.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogoText } from '../../../components/Logos/LogoText';
import { INSTAGRAM_URL } from '../../../lib/siteMeta';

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
const MOTTO = ['Honor the past.', 'Live in the present.', 'Create for the future.'];

type Layout = 'desk' | 'phone';

/* ── The photographs ──────────────────────────────────────────────────── */
const DIR = '/home/scroll';
// A sheet: its size in the photograph's pixels and each character's box on it (left, top, right, bottom).
// The phone's sheet is wider, with bare paper down the left for the meanings; both use the same ink.
type Sheet = { w: number; h: number; boxes: number[][] };
const SHEETS: Record<Layout, Sheet> = {
  desk: { w: 812, h: 2110, boxes: [[118, 200, 670, 632], [173, 775, 693, 1235], [140, 1367, 638, 1845]] },
  phone: { w: 1800, h: 3300, boxes: [[1013, 308, 1565, 740], [1068, 1288, 1588, 1748], [1035, 2268, 1533, 2746]] },
};
const midX = (s: Sheet) => s.boxes.map(b => ((b[0] + b[2]) / 2 / s.w) * 100);
const midY = (s: Sheet) => s.boxes.map(b => ((b[1] + b[3]) / 2 / s.h) * 100);
const WALL_GRAIN = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .85  0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")`;

const CSS = `
/* Local to this preview: the wall the photographs were taken against, the lamp, and the brown of ink on paper. */
.fm-root { --fm-night: rgb(20 14 9); --fm-lamp: 255 206 150; --fm-brown: 46 31 18; --fm-rust: 128 74 32;
  --fm-spot-x: 50%; --fm-spot-y: 16%; --fm-spot-a: 0; --fm-pos: 0; --fm-dim: .56; }
/* The sheet is --fm-w wide; the rollers' sizes follow from the photographs. */
.fm-desk, .fm-ph { --fm-top: calc(var(--fm-w) * .3213); --fm-bot: calc(var(--fm-w) * .248); }
.fm-wall { position: relative; background: var(--fm-night); }
.fm-grain { position: absolute; inset: 0; pointer-events: none; background-image: ${WALL_GRAIN}; opacity: .05; }
.fm-rule { display: block; height: 1px; background: var(--tea-keyline); }

/* Lines that rise in once, one after another, when their block comes into view. */
.fm-rise > * { opacity: 0; transform: translateY(.45em); transition: opacity 1.2s ease, transform 1.4s cubic-bezier(.2,.7,.2,1); }
.fm-rise > *:nth-child(2) { transition-delay: .5s; }
.fm-rise > *:nth-child(3) { transition-delay: 1s; }
.fm-rise.fm-in > * { opacity: 1; transform: none; }

/* ── The hanging scroll: three photographs joined at the brocade seams ── */
.fm-scroll { position: relative; width: var(--fm-w); height: var(--fm-h); }
.fm-scroll img { display: block; max-width: none; user-select: none; }
.fm-cap { position: absolute; pointer-events: none; }
.fm-cap-top { bottom: calc(100% - 1px); left: calc(var(--fm-w) * -.1939); width: calc(var(--fm-w) * 1.3908); filter: brightness(.96); }
.fm-cap-bot { top: calc(100% - 1px); left: calc(var(--fm-w) * -.131); width: calc(var(--fm-w) * 1.263); filter: brightness(.9); }
/* Lamp light on the wall above the scroll. */
.fm-halo { position: absolute; left: -110%; right: -110%; top: calc(var(--fm-top) * -3.6); height: calc(var(--fm-w) * 2.9); pointer-events: none;
  background: radial-gradient(50% 50% at 50% 50%, rgb(var(--fm-lamp) / .2), rgb(var(--fm-lamp) / .07) 55%, transparent 100%); }
.fm-sheet { position: absolute; inset: 0; overflow: hidden; background: rgb(203 180 142);
  box-shadow: 0 calc(var(--fm-w) * .07) calc(var(--fm-w) * .16) rgb(0 0 0 / .7), calc(var(--fm-w) * -.03) calc(var(--fm-w) * .04) calc(var(--fm-w) * .09) rgb(0 0 0 / .5), 0 0 2px rgb(0 0 0 / .8); }
.fm-sheet > img { position: absolute; inset: 0; width: 100%; height: 100%; }
/* The room is dim; the lamp opens on the character being written and moves on with the brush. */
.fm-dim, .fm-fall, .fm-pool { position: absolute; inset: 0; pointer-events: none; }
.fm-dim { background: rgb(126 100 72); mix-blend-mode: multiply;
  -webkit-mask-image: radial-gradient(var(--fm-spot-size) at var(--fm-spot-x) var(--fm-spot-y), rgb(0 0 0 / calc(var(--fm-dim) - var(--fm-dim) * var(--fm-spot-a))) 8%, rgb(0 0 0 / var(--fm-dim)) 100%);
  mask-image: radial-gradient(var(--fm-spot-size) at var(--fm-spot-x) var(--fm-spot-y), rgb(0 0 0 / calc(var(--fm-dim) - var(--fm-dim) * var(--fm-spot-a))) 8%, rgb(0 0 0 / var(--fm-dim)) 100%); }
.fm-fall { background: linear-gradient(to bottom, rgb(255 236 200 / .16), transparent 14%, transparent 60%, rgb(40 24 10 / .3)), linear-gradient(to right, rgb(40 24 10 / .16), transparent 12%, transparent 88%, rgb(40 24 10 / .16)); mix-blend-mode: hard-light; }
.fm-pool { mix-blend-mode: soft-light; opacity: var(--fm-spot-a);
  background: radial-gradient(var(--fm-pool-size) at var(--fm-spot-x) var(--fm-spot-y), rgb(var(--fm-lamp) / .5), transparent 100%); }

/* A character: live text for readers; the photograph's ink arrives on a canvas. */
.fm-zi { position: absolute; display: block; }
.fm-zi canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.fm-zi .fm-glow { mix-blend-mode: screen; filter: blur(calc(var(--fm-w) * .012)); }

.fm-track { position: relative; }
.fm-stage { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: clip; }

/* The brushed character itself, small, beside its meaning, and the one sound under each. */
.fm-glyph { display: block; width: 1.32em; height: 1em; background: currentColor;
  -webkit-mask: var(--fm-glyph) left center / contain no-repeat; mask: var(--fm-glyph) left center / contain no-repeat; }

/* ── Desktop: the house stays upper left; the scroll hangs right of centre and is drawn slowly up past the window;
   the meanings gather at the foot of the left column, the newest at full voice ── */
.fm-desk { --fm-w: min(33vw, 54vh, 560px); --fm-h: calc(var(--fm-w) * 2.5985); --fm-right: clamp(110px, 13.5vw, 260px);
  --fm-spot-size: 110% 27%; --fm-pool-size: 80% 17%; --fm-u: clamp(.74px, .111vh, 1.12px); }
.fm-desk .fm-track { height: 440vh; }
.fm-desk .fm-scroll { position: absolute; top: 0; right: var(--fm-right); will-change: transform;
  transform: translate3d(0, calc((5vh + var(--fm-top)) * (1 - var(--fm-pos)) + (95vh - var(--fm-bot) - var(--fm-h)) * var(--fm-pos)), 0); }
.fm-desk .fm-means { position: absolute; left: 0; bottom: 7vh; box-sizing: content-box; width: min(31vw, 430px); }
.fm-desk .fm-mean { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 1.1s cubic-bezier(.3,.7,.2,1); }
.fm-desk .fm-mean[data-on='true'] { grid-template-rows: 1fr; }
.fm-desk .fm-mean-in { min-height: 0; overflow: hidden; opacity: 0; transform: translateY(14px); transition: opacity .9s ease .15s, transform 1.2s cubic-bezier(.2,.7,.2,1) .15s; }
.fm-desk .fm-mean[data-on='true'] .fm-mean-in { opacity: 1; transform: none; }
.fm-desk .fm-mean-row { display: grid; grid-template-columns: calc(var(--fm-u) * 88) 1fr; align-items: baseline; padding-top: calc(var(--fm-u) * 26);
  font-size: calc(var(--fm-u) * 31); transition: font-size 1s cubic-bezier(.3,.7,.2,1); }
.fm-desk .fm-mean[data-now='true'] .fm-mean-row { font-size: calc(var(--fm-u) * 54); }
.fm-desk .fm-mean h3 { font-size: 1em; line-height: 1.04; color: var(--tea-text-sec); transition: color 1s ease; }
.fm-desk .fm-mean[data-now='true'] h3 { color: var(--tea-text); }
.fm-desk .fm-glyph { align-self: center; color: var(--tea-text-sec); transition: color 1s ease; }
.fm-desk .fm-mean[data-now='true'] .fm-glyph { color: var(--tea-gold-lt); }
.fm-desk .fm-say { font-size: calc(var(--fm-u) * 18); color: var(--tea-gold-lt); }
.fm-desk .fm-mean p { font-size: calc(var(--fm-u) * 15.5); line-height: 1.5; margin-top: calc(var(--fm-u) * 7); color: var(--tea-text-sec); max-width: 23em; transition: font-size 1s cubic-bezier(.3,.7,.2,1), color 1s ease; }
.fm-desk .fm-mean[data-now='true'] p { font-size: calc(var(--fm-u) * 18); color: var(--tea-text); }

/* ── Phone: the whole scroll hangs in the window; each meaning is written on the paper beside its character ── */
.fm-ph { --fm-w: min(75vw, 35.5svh); --fm-h: calc(var(--fm-w) * 1.8333); --fm-dim: .36; --fm-spot-size: 120% 24%; --fm-pool-size: 100% 20%; }
.fm-ph .fm-track { height: 400svh; }
.fm-ph .fm-stage { padding-top: calc(var(--fm-top) + 3.6svh); }
.fm-ph .fm-scroll { margin: 0 auto; }
.fm-ph .fm-halo { display: none; }
.fm-ph .fm-mean { position: absolute; left: 11.6%; width: 45.5%; color: rgb(var(--fm-brown)); mix-blend-mode: multiply; }
.fm-ph .fm-mean > * { opacity: 0; transform: translateY(calc(var(--fm-w) * .02)); transition: opacity 1s ease, transform 1.3s cubic-bezier(.2,.7,.2,1); }
.fm-ph .fm-mean[data-on='true'] > * { opacity: 1; transform: none; }
.fm-ph .fm-mean[data-on='true'] > *:nth-child(2) { transition-delay: .2s; }
.fm-ph .fm-mean[data-on='true'] > *:nth-child(3) { transition-delay: .4s; }
.fm-ph .fm-say { font-size: calc(var(--fm-w) * .056); line-height: 1; color: rgb(var(--fm-rust)); }
.fm-ph .fm-mean h3 { font-size: calc(var(--fm-w) * .084); line-height: 1.05; margin-top: calc(var(--fm-w) * .012); }
.fm-ph .fm-mean p { font-size: calc(var(--fm-w) * .0445); line-height: 1.4; margin-top: calc(var(--fm-w) * .024); color: rgb(var(--fm-brown) / .92); }

/* The closing line has the wall to itself once the scroll has passed. */
.fm-motto { display: grid; place-items: center; text-align: center; min-height: 78vh; min-height: 78svh; }
.fm-ph .fm-motto { min-height: 70svh; }

/* With motion reduced nothing is pinned: every character is lit and every meaning shown. */
.fm-still .fm-track { height: auto; }
.fm-still .fm-dim { -webkit-mask-image: none; mask-image: none; opacity: .28; }
.fm-still .fm-pool { display: none; }
.fm-still .fm-stage { position: relative; }
.fm-still .fm-desk .fm-stage { height: calc(var(--fm-top) + var(--fm-h) + var(--fm-bot) + 14vh); min-height: 100vh; }
.fm-still .fm-ph .fm-stage { height: auto; padding-bottom: calc(var(--fm-bot) + 6svh); }
@media (prefers-reduced-motion: reduce) {
  .fm-rise > *, .fm-mean > *, .fm-mean-in, .fm-mean-row, .fm-mean p { opacity: 1 !important; transform: none !important; transition: none !important; }
}
`;

/* ── Stroke-by-stroke ink ─────────────────────────────────────────────── */
const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => (img.decode ? img.decode().catch(() => undefined) : Promise.resolve()).then(() => resolve(img));
  img.onerror = reject;
  img.src = src;
});
type Ink = { photo: HTMLImageElement; w: number; h: number; when: Uint16Array; cover: Uint8Array; dark: Uint8Array };
const inks: Record<number, Promise<Ink>> = {};
/** A character's own ink, cut from the photograph, and its time map at half size: when the brush reaches each
 *  pixel (0..65534 through the strokes in order) and how much of the pixel belongs to the brushwork. */
function loadInk(n: number): Promise<Ink> {
  inks[n] ??= Promise.all([loadImage(`${DIR}/ink-${n}.webp`), loadImage(`${DIR}/ink-${n}-map.png`)]).then(([photo, map]) => {
    const c = document.createElement('canvas');
    const w = c.width = map.naturalWidth, h = c.height = map.naturalHeight;
    const cx = c.getContext('2d', { willReadFrequently: true })!;
    cx.drawImage(map, 0, 0);
    const d = cx.getImageData(0, 0, w, h).data;
    const when = new Uint16Array(w * h), cover = new Uint8Array(w * h);
    for (let i = 0; i < when.length; i++) { cover[i] = d[i * 4 + 2]; when[i] = cover[i] ? Math.min(65534, (d[i * 4] << 8) | d[i * 4 + 1]) : 65535; }
    // How dark the photograph is at each pixel, so the brush's warmth sits in the ink and not on the paper.
    cx.drawImage(photo, 0, 0, w, h);
    const ph = cx.getImageData(0, 0, w, h).data;
    const dark = new Uint8Array(w * h);
    for (let i = 0; i < dark.length; i++) dark[i] = Math.max(0, Math.min(255, (190 - ph[i * 4 + 1]) * 1.7));
    return { photo, w, h, when, cover, dark };
  });
  return inks[n];
}

const painters = new WeakMap<Element, (lit: number) => void>();
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** One character. Unlit it is the grey ghost already in the sheet's photograph; `lit` 0..1 runs the brush through
 *  its strokes in order, laying the photograph's own ink back. The brush front glows warm and cools to the black. */
const InkZi: React.FC<{ zi: string; index: number; sheet: Sheet }> = ({ zi, index, sheet }) => {
  const host = useRef<HTMLSpanElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = host.current, ink = inkRef.current, glow = glowRef.current;
    if (!el || !ink || !glow) return;
    let src: Ink | null = null;
    let lit = 0;
    let dead = false;
    const css = getComputedStyle(el);
    const rgb = (v: string, fallback: number[]) => { const n = v.match(/[\d.]+/g)?.slice(0, 3).map(Number); return n?.length === 3 ? n : fallback; };
    const ember = rgb(css.getPropertyValue('--tea-gold-rgb'), [176, 141, 87]);
    const flare = rgb(css.getPropertyValue('--fm-lamp'), [255, 206, 150]);
    const layer = () => document.createElement('canvas');
    const cut = layer(), warmth = layer();
    let cutD: ImageData, warmD: ImageData, haloD: ImageData;
    const paint = () => {
      if (!src || dead) return;
      const { w, h, when, cover, dark, photo } = src;
      // The brush overruns the end a little so the last stroke also cools.
      const p = lit * 1.1;
      const c = cutD.data, t = warmD.data, g = haloD.data;
      for (let i = 0; i < when.length; i++) {
        const o = i * 4 + 3;
        if (when[i] === 65535) { c[o] = 0; t[o] = 0; g[o] = 0; continue; }
        const dt = p - when[i] / 65535;
        const on = clamp(dt * 42);
        const warm = on * (1 - clamp((dt - 0.012) * 10));
        c[o] = on * cover[i];
        t[o] = 0.75 * dark[i] * warm;
        g[o] = 70 * warm * warm;
      }
      cut.getContext('2d')!.putImageData(cutD, 0, 0);
      warmth.getContext('2d')!.putImageData(warmD, 0, 0);
      glow.getContext('2d')!.putImageData(haloD, 0, 0);
      const cx = ink.getContext('2d')!;
      cx.imageSmoothingQuality = 'high';
      cx.globalCompositeOperation = 'copy';
      cx.drawImage(photo, 0, 0);
      cx.globalCompositeOperation = 'lighter';
      cx.drawImage(warmth, 0, 0, w, h, 0, 0, ink.width, ink.height);
      cx.globalCompositeOperation = 'destination-in';
      cx.drawImage(cut, 0, 0, w, h, 0, 0, ink.width, ink.height);
    };
    painters.set(el, v => { if (Math.abs(v - lit) > 0.0004 || ((v === 0 || v === 1) && v !== lit)) { lit = v; paint(); } });
    loadInk(index + 1).then(s => {
      if (dead) return;
      src = s;
      ink.width = s.photo.naturalWidth; ink.height = s.photo.naturalHeight;
      cut.width = warmth.width = glow.width = s.w; cut.height = warmth.height = glow.height = s.h;
      const fill = (c: number[]) => { const d = new ImageData(s.w, s.h); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = c[0]; d.data[i + 1] = c[1]; d.data[i + 2] = c[2]; } return d; };
      cutD = fill([255, 255, 255]); warmD = fill(ember); haloD = fill(flare);
      paint();
    }).catch(() => undefined);
    return () => { dead = true; painters.delete(el); };
  }, [index]);
  const [x0, y0, x1, y1] = sheet.boxes[index];
  return (
    <span ref={host} lang="zh" className="fm-zi" data-zi={index}
      style={{ left: `${(x0 / sheet.w) * 100}%`, top: `${(y0 / sheet.h) * 100}%`, width: `${((x1 - x0) / sheet.w) * 100}%`, height: `${((y1 - y0) / sheet.h) * 100}%` }}>
      <span className="sr-only">{zi}</span>
      <canvas ref={inkRef} aria-hidden />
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

// Where in the sticky track each character is lit.
const SPANS: Record<Layout, number[][]> = {
  desk: [[0.06, 0.3], [0.38, 0.62], [0.7, 0.93]],
  phone: [[0.05, 0.3], [0.37, 0.62], [0.69, 0.93]],
};
const smooth = (v: number) => v * v * (3 - 2 * v);

/** Lights the three characters from the scroll position. Each follows the scroll but never faster than a calm hand
 *  would write it, so a flick of the wheel still shows the strokes being laid. A meaning arrives as its character
 *  starts and stays; the one being written is marked as the present one. */
function useLighting(root: React.RefObject<HTMLDivElement | null>, layout: Layout, reduced: boolean) {
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const zis = Array.from(host.querySelectorAll<HTMLElement>('[data-zi]'));
    const means = Array.from(host.querySelectorAll<HTMLElement>('[data-mean]'));
    const track = host.querySelector<HTMLElement>('.fm-track');
    const cur = zis.map(() => 0);
    const mx = midX(SHEETS[layout]), my = midY(SHEETS[layout]);
    const said = new Map<string, string>();
    const say = (el: HTMLElement, key: string, name: string, v: string) => { if (said.get(key) !== v) { said.set(key, v); el.setAttribute(name, v); } };
    const put = (name: string, v: string) => { if (said.get(name) !== v) { said.set(name, v); host.style.setProperty(name, v); } };
    const apply = (want: number[]) => {
      zis.forEach((el, i) => painters.get(el)?.(cur[i]));
      const now = want[2] > 0.02 ? 2 : want[1] > 0.02 ? 1 : 0;
      means.forEach(el => {
        const i = Number(el.dataset.mean);
        say(el, `on${i}`, 'data-on', String(reduced || want[i] > 0.03));
        say(el, `now${i}`, 'data-now', String(reduced || i === now));
      });
      // The lamp moves on as soon as the next character starts.
      const f = clamp(cur[1] * 5) + clamp(cur[2] * 5);
      const at = (v: number[]) => (f <= 1 ? v[0] + (v[1] - v[0]) * smooth(f) : v[1] + (v[2] - v[1]) * smooth(f - 1));
      put('--fm-spot-x', `${at(mx).toFixed(2)}%`);
      put('--fm-spot-y', `${at(my).toFixed(2)}%`);
      put('--fm-spot-a', clamp(cur[0] * 5).toFixed(3));
    };
    if (reduced) {
      cur.fill(1);
      put('--fm-pos', '0');
      apply([1, 1, 1]);
      // The ink photographs may still be loading; painters register and then paint lit.
      const t = window.setInterval(() => zis.forEach(el => painters.get(el)?.(1)), 300);
      const stop = window.setTimeout(() => clearInterval(t), 4000);
      return () => { clearInterval(t); clearTimeout(stop); };
    }
    const targets = (): { want: number[]; pos: number } => {
      if (!track) return { want: [0, 0, 0], pos: 0 };
      const r = track.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
      // Desktop: the scroll is drawn up steadily while the page is pinned.
      return { want: SPANS[layout].map(([a, b]) => clamp((p - a) / (b - a))), pos: layout === 'desk' ? clamp((p - 0.02) / 0.94) : 0 };
    };
    let raf = 0;
    let last = performance.now();
    let seen = false;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { want, pos } = targets();
      cur.forEach((c, i) => { cur[i] = c + clamp(want[i] - c, -dt * 0.62, dt * 0.62); });
      put('--fm-pos', pos.toFixed(4));
      apply(want);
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
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`fm-rise ${seen ? 'fm-in' : ''} ${className}`}>{children}</div>;
};

/** The hanging scroll: the roller photographs above and below the sheet, the unlit sheet, the three characters
 *  and the lamp. Children are written on the paper, under the lamp's shade. */
const Hanging: React.FC<{ layout: Layout; children?: React.ReactNode }> = ({ layout, children }) => {
  const sheet = SHEETS[layout];
  return (
    <div className="fm-scroll">
      <span aria-hidden className="fm-halo" />
      <img aria-hidden alt="" className="fm-cap fm-cap-top" src={`${DIR}/scroll-top.webp`} width={1420} height={328} />
      <img aria-hidden alt="" className="fm-cap fm-cap-bot" src={`${DIR}/scroll-bottom.webp`} width={1436} height={282} />
      <div className="fm-sheet">
        {layout === 'desk'
          ? <img alt="" src={`${DIR}/scroll-unlit.webp`} srcSet={`${DIR}/scroll-unlit-406.webp 406w, ${DIR}/scroll-unlit.webp 812w`} sizes="33vw" width={812} height={2110} />
          : <img alt="" src={`${DIR}/scroll-unlit-phone.webp`} width={900} height={1650} />}
        {FACETS.map((c, i) => <InkZi key={c.zi} zi={c.zi} index={i} sheet={sheet} />)}
        {children}
        <span aria-hidden className="fm-dim" />
        <span aria-hidden className="fm-pool" />
        <span aria-hidden className="fm-fall" />
      </div>
    </div>
  );
};

/** The house, upper left: the mark, what it is, then the entry for its two halves, set as the title of what follows. */
const House: React.FC<{ className?: string; size?: number }> = ({ className = '', size = 25 }) => (
  <div className={className}>
    <LogoText size="panel" color="var(--tea-text)" className="h-[64px] w-auto" />
    <p className={`${BODY} mt-7 text-tea-text-sec`}>{HOME_LINE}</p>
    <span aria-hidden className="fm-rule mt-8 w-10" />
    <div className={`${DISPLAY} mt-7 leading-[1.3] text-tea-text`} style={{ fontSize: size }}>
      <p>tea <span className="text-tea-text-dim">·</span> <i className="text-tea-text-sec">leaf and water</i></p>
      <p><span className="text-tea-gold-lt">jiā</span> <span className="text-tea-text-dim">·</span> <i>one sound, three pillars…</i></p>
    </div>
    <p className={`${BODY} mt-4 text-tea-text`}>{JIA_LINE}</p>
  </div>
);

/** One meaning. Desktop: the brushed character in small beside the word, its one sound beneath it. */
const DeskMeaning: React.FC<{ index: number }> = ({ index }) => (
  <div className="fm-mean" data-mean={index} data-on="false" data-now="false">
    <div className="fm-mean-in">
      <div className="fm-mean-row">
        <span role="img" aria-label={FACETS[index].zi} lang="zh" className="fm-glyph" style={{ '--fm-glyph': `url(${DIR}/glyph-${index + 1}.png)` } as React.CSSProperties} />
        <h3 className={DISPLAY}>{FACETS[index].title}</h3>
        <span className="fm-say font-display italic">jiā</span>
        <p className="font-body">{FACETS[index].text}</p>
      </div>
    </div>
  </div>
);

/** One meaning, written on the paper to the left of its character. */
const PaperMeaning: React.FC<{ index: number }> = ({ index }) => {
  const sheet = SHEETS.phone;
  return (
    <div className="fm-mean" data-mean={index} data-on="false" data-now="false" style={{ top: `${((sheet.boxes[index][1] - 30) / sheet.h) * 100}%` }}>
      <p className="fm-say font-display italic">jiā</p>
      <h3 className={DISPLAY}>{FACETS[index].title}</h3>
      <p className="font-body">{FACETS[index].text}</p>
    </div>
  );
};

/** The closing line, alone on the wall after the scroll: one sentence after another. */
const Motto: React.FC<{ size: number | string; stacked?: boolean }> = ({ size, stacked }) => (
  <div className={`${EDGE} fm-motto`}>
    <Rise className={`${DISPLAY} italic leading-[1.3] text-tea-text`}>
      {MOTTO.map(m => <span key={m} className={stacked ? 'block' : 'inline-block px-[.22em]'} style={{ fontSize: size }}>{m}</span>)}
    </Rise>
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

/* ── Desktop ── */
const Desktop: React.FC = () => (
  <div className="fm-desk">
    <div className="fm-track">
      <div className="fm-stage">
        <Hanging layout="desk" />
        <House className={`${EDGE} absolute left-0 top-[6vh] box-content w-[min(27vw,350px)] !pr-0`} />
        <div className={`${EDGE} fm-means !pr-0`}>
          {FACETS.map((c, i) => <DeskMeaning key={c.zi} index={i} />)}
        </div>
      </div>
    </div>
    <Motto size="clamp(30px, 3.1vw, 50px)" />
    <QuietEnding />
  </div>
);

/* ── Phone ── */
const Phone: React.FC = () => (
  <div className="fm-ph">
    <House className={`${EDGE} pt-20 pb-24`} size={24} />
    <div className="fm-track">
      <div className="fm-stage">
        <Hanging layout="phone">
          {FACETS.map((c, i) => <PaperMeaning key={c.zi} index={i} />)}
        </Hanging>
      </div>
    </div>
    <Motto size={31} stacked />
    <QuietEnding />
  </div>
);

const FooterMeaningPreview: React.FC = () => {
  const reduced = useReducedMotion();
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const layout: Layout = wide ? 'desk' : 'phone';
  const root = useRef<HTMLDivElement>(null);
  useLighting(root, layout, reduced);
  return (
    // The app's page padding is undone so the section runs edge to edge, as it does on the home page.
    <div className="fm-root min-h-screen bg-tea-bg lining-nums -mx-4 md:-mx-6 lg:-mr-10 lg:ml-[calc(-1*var(--teajia-sidebar-w)-2.5rem)]">
      <style>{CSS}</style>
      <section aria-label="The house" data-look="3" data-layout={layout}>
        <div ref={root} key={layout} className={`fm-wall ${reduced ? 'fm-still' : ''}`} style={{ overflow: 'clip' }}>
          {layout === 'desk' ? <Desktop /> : <Phone />}
          <div aria-hidden className="fm-grain z-20" />
        </div>
      </section>
    </div>
  );
};

export default FooterMeaningPreview;
