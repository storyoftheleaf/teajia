// Dev-only build of the home page's closing section ("The house"), round 4:
// the Hanging Scroll as a photograph. The sheet, its brocade and its rollers are
// photographs in /public/home/scroll; the ink is the photograph's own, laid back
// over an unlit copy in stroke order. /preview/footer-meaning (desktop), and on
// a phone ?phone=a|b|c for three ways the scroll could sit in a narrow window.
// Mounted from App.tsx inside the import.meta.env.DEV block only. Throwaway:
// the chosen build moves into HomeV2Page and this folder is deleted.
import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
const MOTTO = 'Honor the past. Live in the present. Create for the future.';

type Layout = 'desk' | 'a' | 'b' | 'c';

/* ── The photographs ──────────────────────────────────────────────────── */
const DIR = '/home/scroll';
// The sheet is 1024 x 1434. Each character: its box on the sheet (left, top, right, bottom).
const SHEET_W = 1024, SHEET_H = 1434;
const BOXES = [[239, 19, 791, 451], [294, 464, 814, 924], [261, 926, 759, 1404]];
const MID_X = BOXES.map(b => ((b[0] + b[2]) / 2 / SHEET_W) * 100);
const MID_Y = BOXES.map(b => ((b[1] + b[3]) / 2 / SHEET_H) * 100);
const WALL_GRAIN = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .85  0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")`;

const CSS = `
/* Local to this preview: the wall the photographs were taken against, and the lamp. */
.fm-root { --fm-night: rgb(20 14 9); --fm-lamp: 255 206 150;
  --fm-spot-x: 50%; --fm-spot-y: 16%; --fm-spot-a: 0; --fm-pos: 0; }
/* The sheet is --fm-w wide; its height and the rollers' follow from the photographs. */
.fm-desk, .fm-pa, .fm-pb, .fm-pc { --fm-h: calc(var(--fm-w) * 1.4004); --fm-top: calc(var(--fm-w) * .3213); --fm-bot: calc(var(--fm-w) * .248); }
.fm-wall { position: relative; background: var(--fm-night); }
.fm-grain { position: absolute; inset: 0; pointer-events: none; background-image: ${WALL_GRAIN}; opacity: .05; }
.fm-rule { display: block; height: 1px; background: var(--tea-keyline); }

/* Lines that rise in once, when their block comes into view. */
.fm-rise > * { opacity: 0; transform: translateY(.45em); transition: opacity 1.1s ease, transform 1.3s cubic-bezier(.2,.7,.2,1); }
.fm-rise.fm-in > * { opacity: 1; transform: none; }

/* ── The hanging scroll: three photographs joined at the brocade seams ── */
.fm-scroll { position: relative; width: var(--fm-w); height: var(--fm-h); }
.fm-scroll img { display: block; max-width: none; user-select: none; }
.fm-cap { position: absolute; pointer-events: none; }
.fm-cap-top { bottom: calc(100% - 1px); left: calc(var(--fm-w) * -.2507); width: calc(var(--fm-w) * 1.5044); filter: brightness(.96); }
.fm-cap-bot { top: calc(100% - 1px); left: calc(var(--fm-w) * -.175); width: calc(var(--fm-w) * 1.3509); filter: brightness(.9); }
/* Lamp light on the wall above the scroll, and the shadow the scroll throws below itself. */
.fm-halo { position: absolute; left: -90%; right: -90%; top: calc(var(--fm-top) * -3.6); height: calc(var(--fm-w) * 2.3); pointer-events: none;
  background: radial-gradient(50% 50% at 50% 50%, rgb(var(--fm-lamp) / .2), rgb(var(--fm-lamp) / .07) 55%, transparent 100%); }
.fm-pa .fm-halo, .fm-pb .fm-halo, .fm-pc .fm-halo { display: none; }
.fm-sheet { position: absolute; inset: 0; overflow: hidden; background: rgb(203 180 142);
  box-shadow: 0 calc(var(--fm-w) * .07) calc(var(--fm-w) * .16) rgb(0 0 0 / .7), calc(var(--fm-w) * -.03) calc(var(--fm-w) * .04) calc(var(--fm-w) * .09) rgb(0 0 0 / .5), 0 0 2px rgb(0 0 0 / .8); }
.fm-sheet > img { position: absolute; inset: 0; width: 100%; height: 100%; }
/* The room is dim; the lamp opens on the character being written and moves on with the brush. */
.fm-dim, .fm-fall, .fm-pool { position: absolute; inset: 0; pointer-events: none; }
.fm-dim { background: rgb(126 100 72); mix-blend-mode: multiply;
  -webkit-mask-image: radial-gradient(78% 27% at var(--fm-spot-x) var(--fm-spot-y), rgb(0 0 0 / calc(.56 - .56 * var(--fm-spot-a))) 18%, rgb(0 0 0 / .56) 100%);
  mask-image: radial-gradient(78% 27% at var(--fm-spot-x) var(--fm-spot-y), rgb(0 0 0 / calc(.56 - .56 * var(--fm-spot-a))) 18%, rgb(0 0 0 / .56) 100%); }
.fm-fall { background: linear-gradient(to bottom, rgb(var(--fm-lamp) / .1), transparent 16%, transparent 55%, rgb(40 24 10 / .24)); mix-blend-mode: multiply; }
.fm-pool { mix-blend-mode: soft-light; opacity: var(--fm-spot-a);
  background: radial-gradient(60% 21% at var(--fm-spot-x) var(--fm-spot-y), rgb(var(--fm-lamp) / .5), transparent 100%); }

/* A character: live text for readers; the photograph's ink arrives on a canvas. */
.fm-zi { position: absolute; display: block; }
.fm-zi canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.fm-zi .fm-glow { mix-blend-mode: screen; filter: blur(calc(var(--fm-w) * .012)); }

/* A meaning arrives while its character is being lit. */
.fm-mean > * { opacity: 0; transform: translateY(18px); transition: opacity .9s ease, transform 1.2s cubic-bezier(.2,.7,.2,1); }
.fm-mean[data-on='true'] > * { opacity: 1; transform: none; }
.fm-mean[data-on='true'] > *:nth-child(2) { transition-delay: .28s; }
.fm-mean h3 { transition: color 1.2s ease, opacity .9s ease, transform 1.2s cubic-bezier(.2,.7,.2,1); }
.fm-motto-line { opacity: 0; transform: translateY(10px); transition: opacity 1.4s ease, transform 1.6s ease; }
[data-motto='true'] .fm-motto-line { opacity: 1; transform: none; }

.fm-track { position: relative; }
.fm-stage { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: clip; }

/* ── Desktop: the scroll hangs right of centre and is drawn slowly up past the window ── */
.fm-desk { --fm-w: min(66vh, 40vw, 720px); --fm-right: clamp(96px, 8.5vw, 190px); }
.fm-desk .fm-track { height: 440vh; }
.fm-desk .fm-scroll { position: absolute; top: 0; right: var(--fm-right); will-change: transform;
  transform: translate3d(0, calc((5vh + var(--fm-top)) * (1 - var(--fm-pos)) + (95vh - var(--fm-bot) - var(--fm-h)) * var(--fm-pos)), 0); }
.fm-desk .fm-lines { transition: opacity .9s ease; }
@media (max-width: 1679px) { [data-lit='true'] .fm-desk .fm-lines { opacity: 0; } }
.fm-desk .fm-mean { position: absolute; right: calc(100% + var(--fm-w) * .13 + clamp(20px, 2.4vw, 48px)); width: min(22vw, 310px); transform: translateY(-50%); }
.fm-desk .fm-mean[data-now='false'] h3 { color: var(--tea-text-sec); }

/* ── Phone a: the whole scroll, its meanings beneath on the dark ── */
.fm-pa { --fm-w: min(70vw, 31svh); }
.fm-pa .fm-track { height: 430svh; }
.fm-pa .fm-stage { padding-top: calc(var(--fm-top) + 2svh); }
.fm-pa .fm-scroll { margin: 0 auto; }
.fm-pa .fm-means { display: grid; margin: calc(var(--fm-bot) + 2.2svh) 24px 0; }
.fm-pa .fm-mean { grid-area: 1 / 1; }
.fm-pa .fm-mean:not([data-on='true']) > * { transition-duration: .45s; transform: translateY(-10px); }

/* ── Phone b: close to the paper, one character at a time under the lamp ── */
.fm-pb { --fm-w: min(118vw, 60svh); }
.fm-pb .fm-track { height: 470svh; }
.fm-pb .fm-window { position: absolute; inset: 0 0 auto; height: 61svh; overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, black 66%, transparent 99%); mask-image: linear-gradient(to bottom, black 66%, transparent 99%); }
.fm-pb .fm-scroll { position: absolute; top: 0; left: calc(50% - var(--fm-w) * .52); will-change: transform;
  transform: translate3d(0, calc(29svh - var(--fm-h) * (.164 + .324 * var(--fm-pos))), 0); }
.fm-pb .fm-sheet { box-shadow: none; }
.fm-pb .fm-means { position: absolute; left: 24px; right: 24px; top: 62svh; display: grid; }
.fm-pb .fm-mean { grid-area: 1 / 1; }
.fm-pb .fm-mean:not([data-on='true']) > * { transition-duration: .45s; transform: translateY(-10px); }

/* ── Phone c: a small scroll hung at the right, the three meanings down the left ── */
/* The rollers' ends would run off the screen here, so the photographs are trimmed to the cloth. */
.fm-pc { --fm-w: min(40vw, 22svh); }
.fm-pc .fm-track { height: 420svh; }
.fm-pc .fm-hung { position: absolute; right: 16px; top: calc(46svh - var(--fm-h) * .5); filter: drop-shadow(0 18px 26px rgb(0 0 0 / .7)) drop-shadow(-8px 8px 14px rgb(0 0 0 / .45)); }
.fm-pc .fm-scroll { clip-path: inset(calc(var(--fm-top) * -.485) 0 calc(var(--fm-bot) * -.7) 0); }

.fm-pc .fm-mean { position: absolute; left: 24px; right: calc(var(--fm-w) + 34px); transform: translateY(-50%); }
.fm-pc .fm-mean[data-now='false'] h3 { color: var(--tea-text-sec); }

/* With motion reduced nothing is pinned: every character is lit and every meaning shown. */
.fm-still .fm-track { height: auto; }
.fm-still .fm-dim { -webkit-mask-image: none; mask-image: none; opacity: .28; }
.fm-still .fm-pool { display: none; }
.fm-still .fm-stage { position: relative; }
.fm-still.fm-wall .fm-pa .fm-stage { height: auto; padding-bottom: 8svh; }
.fm-still .fm-pa .fm-means { display: block; }
.fm-still .fm-pa .fm-mean + .fm-mean { margin-top: 28px; }
@media (prefers-reduced-motion: reduce) {
  .fm-rise > *, .fm-mean > *, .fm-motto-line { opacity: 1 !important; transform: none !important; transition: none !important; }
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
const InkZi: React.FC<{ zi: string; index: number }> = ({ zi, index }) => {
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
  const [x0, y0, x1, y1] = BOXES[index];
  return (
    <span ref={host} lang="zh" className="fm-zi" data-zi={index}
      style={{ left: `${(x0 / SHEET_W) * 100}%`, top: `${(y0 / SHEET_H) * 100}%`, width: `${((x1 - x0) / SHEET_W) * 100}%`, height: `${((y1 - y0) / SHEET_H) * 100}%` }}>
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
  a: [[0.04, 0.3], [0.36, 0.62], [0.68, 0.93]],
  b: [[0.03, 0.25], [0.38, 0.6], [0.73, 0.95]],
  c: [[0.04, 0.3], [0.36, 0.62], [0.68, 0.93]],
};
const smooth = (v: number) => v * v * (3 - 2 * v);
const ONE_AT_A_TIME: Layout[] = ['a', 'b'];

/** Lights the three characters from the scroll position. Each follows the scroll but never faster than a calm hand
 *  would write it, so a flick of the wheel still shows the strokes being laid. */
function useLighting(root: React.RefObject<HTMLDivElement | null>, layout: Layout, reduced: boolean) {
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const zis = Array.from(host.querySelectorAll<HTMLElement>('[data-zi]'));
    const means = Array.from(host.querySelectorAll<HTMLElement>('[data-mean]'));
    const track = host.querySelector<HTMLElement>('.fm-track');
    const cur = zis.map(() => 0);
    const said = new Map<string, string>();
    const say = (el: HTMLElement, key: string, name: string, v: string) => { if (said.get(key) !== v) { said.set(key, v); el.setAttribute(name, v); } };
    const put = (name: string, v: string) => { if (said.get(name) !== v) { said.set(name, v); host.style.setProperty(name, v); } };
    const apply = (want: number[], motto: boolean) => {
      zis.forEach((el, i) => painters.get(el)?.(cur[i]));
      const now = want[2] > 0.02 ? 2 : want[1] > 0.02 ? 1 : 0;
      means.forEach(el => {
        const i = Number(el.dataset.mean);
        let on = reduced || (want[i] > 0.03 && (!ONE_AT_A_TIME.includes(layout) || i === now));
        // Desktop: a meaning that has been carried up beside the logo steps back.
        if (on && !reduced && layout === 'desk' && i !== now && el.getBoundingClientRect().top < 150) on = false;
        say(el, `on${i}`, 'data-on', String(on));
        say(el, `now${i}`, 'data-now', String(reduced || i === now));
      });
      say(host, 'motto', 'data-motto', String(motto));
      // On a narrower desktop the opening lines step back so the first meaning has the wall to itself.
      say(host, 'lit', 'data-lit', String(cur[0] > 0.02));
      // The lamp moves on as soon as the next character starts.
      const f = clamp(cur[1] * 5) + clamp(cur[2] * 5);
      const at = (v: number[]) => (f <= 1 ? v[0] + (v[1] - v[0]) * smooth(f) : v[1] + (v[2] - v[1]) * smooth(f - 1));
      put('--fm-spot-x', `${at(MID_X).toFixed(2)}%`);
      put('--fm-spot-y', `${at(MID_Y).toFixed(2)}%`);
      put('--fm-spot-a', clamp(cur[0] * 5).toFixed(3));
    };
    if (reduced) {
      cur.fill(1);
      put('--fm-pos', layout === 'desk' ? '0.5' : '0');
      apply([1, 1, 1], true);
      // The ink photographs may still be loading; painters register and then paint lit.
      const t = window.setInterval(() => zis.forEach(el => painters.get(el)?.(1)), 300);
      const stop = window.setTimeout(() => clearInterval(t), 4000);
      return () => { clearInterval(t); clearTimeout(stop); };
    }
    const targets = (): { want: number[]; pos: number; motto: boolean } => {
      if (!track) return { want: [0, 0, 0], pos: 0, motto: false };
      const r = track.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight));
      const want = SPANS[layout].map(([a, b]) => clamp((p - a) / (b - a)));
      let pos = 0;
      // Desktop: the scroll is drawn up steadily. Phone b: the paper travels from one character to the next.
      if (layout === 'desk') pos = clamp((p - 0.02) / 0.94);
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
      put('--fm-pos', pos.toFixed(4));
      apply(want, motto);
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

/** The hanging scroll: the roller photographs above and below the sheet, the unlit sheet, the three characters
 *  and the lamp. `sizes` tells the browser how wide the sheet is shown so a phone takes the small file. */
const Hanging: React.FC<{ sizes: string; children?: React.ReactNode }> = ({ sizes, children }) => (
  <div className="fm-scroll">
    <span aria-hidden className="fm-halo" />
    <img aria-hidden alt="" className="fm-cap fm-cap-top" src={`${DIR}/scroll-top.webp`} width={1536} height={328} />
    <img aria-hidden alt="" className="fm-cap fm-cap-bot" src={`${DIR}/scroll-bottom.webp`} width={1536} height={282} />
    <div className="fm-sheet">
      <img alt="" src={`${DIR}/scroll-unlit.webp`} srcSet={`${DIR}/scroll-unlit-640.webp 640w, ${DIR}/scroll-unlit.webp 1024w`} sizes={sizes} width={SHEET_W} height={SHEET_H} />
      {FACETS.map((c, i) => <InkZi key={c.zi} zi={c.zi} index={i} />)}
      <span aria-hidden className="fm-dim" />
      <span aria-hidden className="fm-pool" />
      <span aria-hidden className="fm-fall" />
    </div>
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
    <div className="fm-lines">
      <p className={`${BODY} mt-7 text-tea-text`}>{HOME_LINE}</p>
      <Dictionary className="mt-6" />
      <p className={`${META} mt-3 text-tea-text-sec`}>{JIA_LINE}</p>
    </div>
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

/* ── Desktop ── */
const Desktop: React.FC = () => (
  <div className="fm-desk">
    <div className="fm-track">
      <div className="fm-stage">
        <Hanging sizes="40vw">
          {FACETS.map((c, i) => <Meaning key={c.zi} index={i} title={68} style={{ top: `${MID_Y[i]}%` }} line="font-body text-ui-18 leading-[1.55] text-tea-text-sec" />)}
        </Hanging>
        <House className={`${EDGE} absolute left-0 top-[7vh] box-content w-[min(19vw,270px)] !pr-0`} logo="h-[64px]" />
        <p className={`${EDGE} ${DISPLAY} fm-motto-line absolute bottom-[5vh] left-0 italic text-tea-text`} style={{ fontSize: 26 }}>{MOTTO}</p>
      </div>
    </div>
    <QuietEnding className="pt-[30vh]" />
  </div>
);

/* ── Phone a ── */
const PhoneA: React.FC = () => (
  <div className="fm-pa">
    <House className={`${EDGE} pt-20 pb-20`} logo="h-[64px]" />
    <div className="fm-track">
      <div className="fm-stage">
        <Hanging sizes="70vw" />
        <div className="fm-means">
          {FACETS.map((c, i) => <Meaning key={c.zi} index={i} title={44} line="font-body text-ui-18 leading-[1.5] text-tea-text-sec max-w-[28ch]" />)}
        </div>
      </div>
    </div>
    <PhoneMotto className="pt-24 pb-24" />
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
          <Hanging sizes="118vw" />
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
const C_Y = [17, 43, 69];
const PhoneC: React.FC = () => (
  <div className="fm-pc">
    <House className={`${EDGE} pt-20 pb-24`} logo="h-[64px]" />
    <div className="fm-track">
      <div className="fm-stage">
        <div className="fm-hung"><Hanging sizes="40vw" /></div>
        {FACETS.map((c, i) => <Meaning key={c.zi} index={i} title={32} style={{ top: `${C_Y[i]}svh` }} line="font-body text-ui-16 leading-[1.45] text-tea-text-sec" />)}
      </div>
    </div>
    <PhoneMotto className="pt-24 pb-24" />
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
