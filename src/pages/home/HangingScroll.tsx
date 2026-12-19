// The home page's closing section, "The house": the photographic hanging scroll Adrian approved (2026-12-16).
// Desktop: the scroll in the middle of a strict grid, the house on its left, each meaning on its right level with
// its character; the scroll is drawn slowly up past the window.
// Phone: one long scroll, held in the window and drawn up one character at a time. Each character waits as a grey
// ghost; the scroll stops on it while it is written stroke by stroke and its meaning is written on the paper directly under it, centred, over the next ghost.
// The ending is the scroll's own ending on the same wall, under the bottom roller: the motto, a gold hairline, the
// invitation (signed out only) and one line of links, all on the scroll's axis.
// The sheets, brocade and rollers are photographs in /public/home/scroll; the ink is the photograph's own, laid back
// over an unlit copy in stroke order. HomePage loads this file, its styles and its photographs only as the section
// comes near, so a first visit downloads none of it.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogoText } from '../../components/Logos/LogoText';
import { INSTAGRAM_URL } from '../../lib/siteMeta';
import { api } from '../../lib/api';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useIsWide } from '../../hooks/useIsWide';
import './hangingScroll.css';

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
type Sheet = { w: number; h: number; boxes: number[][] };
/** Desktop: the paper just wider than the brushwork. */
const NARROW: Sheet = { w: 812, h: 2110, boxes: [[118, 200, 670, 632], [173, 775, 693, 1235], [140, 1367, 638, 1845]] };
/** Phone: one long sheet, each character most of the paper's width and centred on it, bare paper under the last for its words.
 *  The characters sit close (Adrian, 2026-12-18: "less space between the letters"): 94px of bare paper was taken out of each gap. */
const LONG: Sheet = { w: 720, h: 2072, boxes: [[84, 170, 636, 602], [100, 658, 620, 1118], [111, 1174, 609, 1652]] };
const midX = (s: Sheet) => s.boxes.map(b => ((b[0] + b[2]) / 2 / s.w) * 100);
const midY = (s: Sheet) => s.boxes.map(b => ((b[1] + b[3]) / 2 / s.h) * 100);

/* ── Stroke-by-stroke ink ─────────────────────────────────────────────── */
const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.decoding = 'async';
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
  // A failed load may be tried again the next time the section mounts.
  inks[n].catch(() => { delete inks[n]; });
  return inks[n];
}

const painters = new WeakMap<Element, (lit: number) => void>();
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** One character. Unlit it is the grey ghost already in the sheet's photograph; `lit` 0..1 runs the brush through
 *  its strokes in order, laying the photograph's own ink back. The brush front glows warm and cools to the black. */
const InkZi: React.FC<{ index: number; sheet: Sheet }> = ({ index, sheet }) => {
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
    const flare = rgb(css.getPropertyValue('--hs-lamp-rgb'), [255, 206, 150]);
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
    <span ref={host} lang="zh" className="hs-zi" data-zi={index}
      style={{ left: `${(x0 / sheet.w) * 100}%`, top: `${(y0 / sheet.h) * 100}%`, width: `${((x1 - x0) / sheet.w) * 100}%`, height: `${((y1 - y0) / sheet.h) * 100}%` }}>
      <span className="sr-only">{FACETS[index].zi}</span>
      <canvas ref={inkRef} aria-hidden />
      <canvas ref={glowRef} aria-hidden className="hs-glow" />
    </span>
  );
};

// Where in the pinned track each character is written, and how far the scroll has been drawn up by then
// (track position, share of its travel). The first starts a little before the scroll is pinned, so the light is
// already coming as it arrives (Adrian, 2026-12-18: "start coming in before it hits the bottom").
// Desktop: it moves least while the first character is written, so that meaning arrives just under the house.
const SPANS = [[-0.05, 0.11], [0.29, 0.42], [0.57, 0.7]];
const PAN = [[0, 0], [0.2, 0.06], [0.49, 0.4], [0.77, 0.82], [1, 1]];
// Phone: the scroll stops on each character while it is written and its meaning is read, then moves on to the
// next (Adrian, 2026-12-18: "it's not pausing so it's very easy to scroll through all three"). The holds are
// where the travel does not change.
const PH_SPANS = [[-0.08, 0.06], [0.36, 0.46], [0.7, 0.8]];
const PH_PAN = [[0, 0], [0.2, 0], [0.33, 0.47], [0.56, 0.47], [0.68, 1], [1, 1]];
// Phone with motion reduced: nothing is pinned; a character is lit as its middle passes this share of the window.
const LIGHT_FROM = 0.8;
const LIGHT_TO = 0.6;
/** How fast a sure hand writes: one character in about two thirds of a second (Adrian, 2026-12-18: "slightly too slow"). */
const WRITE = 1.6;
const smooth = (v: number) => v * v * (3 - 2 * v);
/** The travel at track position p. With `ease` each stretch starts and ends gently, so the phone's scroll never
 *  starts or stops a hold with a jolt; the desktop's travel runs straight from one stretch into the next. */
const panAt = (pan: number[][], p: number, ease: boolean) => {
  if (p <= 0) return 0;
  for (let k = 1; k < pan.length; k++) if (p <= pan[k][0]) {
    const [a, ya] = pan[k - 1], [b, yb] = pan[k], t = (p - a) / (b - a);
    return ya + (yb - ya) * (ease ? smooth(t) : t);
  }
  return 1;
};

/** Lights the three characters from the scroll position. Each follows the scroll but never faster than a calm hand
 *  would write it, so a flick of the wheel still shows the strokes being laid. Both layouts pin the scroll and
 *  draw it up past the window. Desktop: a meaning arrives as its character starts and stays. Phone: a meaning is on the paper from when its character is a third written until the
 *  ghost under it is half written in its turn. */
function useLighting(root: React.RefObject<HTMLDivElement | null>, layout: Layout, sheet: Sheet, reduced: boolean) {
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const zis = Array.from(host.querySelectorAll<HTMLElement>('[data-zi]'));
    const means = Array.from(host.querySelectorAll<HTMLElement>('[data-mean]'));
    const track = host.querySelector<HTMLElement>('.hs-track');
    const phone = layout === 'phone';
    const cur = zis.map(() => 0);
    const mx = midX(sheet), my = midY(sheet);
    const said = new Map<string, string>();
    const say = (el: HTMLElement, key: string, name: string, v: string) => { if (said.get(key) !== v) { said.set(key, v); el.setAttribute(name, v); } };
    const put = (name: string, v: string) => { if (said.get(name) !== v) { said.set(name, v); host.style.setProperty(name, v); } };
    const apply = (want: number[]) => {
      zis.forEach((el, i) => painters.get(el)?.(cur[i]));
      const now = want[2] > 0.02 ? 2 : want[1] > 0.02 ? 1 : 0;
      means.forEach(el => {
        const i = Number(el.dataset.mean);
        const next = i < 2 ? Math.max(want[i + 1], cur[i + 1]) : 0;
        say(el, `on${i}`, 'data-on', String(phone ? cur[i] > 0.3 && next < 0.5 : reduced || want[i] > 0.03));
        say(el, `now${i}`, 'data-now', String(reduced || i === now));
      });
      // The lamp moves on as soon as the next character starts. On the phone it also takes in the words beneath.
      const f = clamp(cur[1] * 5) + clamp(cur[2] * 5);
      const at = (v: number[]) => (f <= 1 ? v[0] + (v[1] - v[0]) * smooth(f) : v[1] + (v[2] - v[1]) * smooth(f - 1));
      put('--hs-spot-x', `${at(mx).toFixed(2)}%`);
      put('--hs-spot-y', `${(at(my) + (phone ? 6 : 0)).toFixed(2)}%`);
      put('--hs-spot-a', clamp(cur[0] * 5).toFixed(3));
    };
    if (reduced && !phone) {
      cur.fill(1);
      put('--hs-pos', '0');
      put('--hs-out', '0');
      apply([1, 1, 1]);
      // The ink photographs may still be loading; painters register and then paint lit.
      const t = window.setInterval(() => zis.forEach(el => painters.get(el)?.(1)), 300);
      const stop = window.setTimeout(() => clearInterval(t), 4000);
      return () => { clearInterval(t); clearTimeout(stop); };
    }
    const targets = (): { want: number[]; pos: number; out: number } => {
      const vh = window.innerHeight;
      if (phone && reduced) {
        const want = zis.map(el => {
          const r = el.getBoundingClientRect();
          return clamp((LIGHT_FROM - (r.top + r.height / 2) / vh) / (LIGHT_FROM - LIGHT_TO));
        });
        return { want, pos: 0, out: 0 };
      }
      if (!track) return { want: [0, 0, 0], pos: 0, out: 0 };
      const r = track.getBoundingClientRect();
      // Not clamped below: the first character starts before the track is pinned.
      const p = Math.min(1, -r.top / Math.max(1, r.height - vh));
      const spans = phone ? PH_SPANS : SPANS;
      // Past the pinned track the whole wall moves on; the house, cut by the window's top, is let go over a third
      // of the window, so the ending comes in under it rather than all at once.
      return { want: spans.map(([a, b]) => clamp((p - a) / (b - a))), pos: panAt(phone ? PH_PAN : PAN, p, phone), out: clamp((vh - r.bottom) / (vh * 0.35)) };
    };
    let raf = 0;
    let last = performance.now();
    let seen = false;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { want, pos, out } = targets();
      // With motion reduced a character is simply lit or not.
      cur.forEach((c, i) => { cur[i] = reduced ? (want[i] >= 0.5 ? 1 : 0) : c + clamp(want[i] - c, -dt * WRITE, dt * WRITE); });
      put('--hs-pos', pos.toFixed(4));
      put('--hs-out', out.toFixed(3));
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
  }, [root, layout, sheet, reduced]);
}

/** The sheet of paper: its photograph, its characters, anything written on it, and the lamp over all of it. */
const Paper: React.FC<{ src: string; srcSet?: string; sheet: Sheet; children?: React.ReactNode }> = ({ src, srcSet, sheet, children }) => (
  <div className="hs-sheet">
    <img alt="" src={src} srcSet={srcSet} sizes={srcSet ? '33vw' : undefined} width={sheet.w} height={sheet.h} loading="lazy" decoding="async" />
    {FACETS.map((c, i) => <InkZi key={c.zi} index={i} sheet={sheet} />)}
    {children}
    <span aria-hidden className="hs-dim" />
    <span aria-hidden className="hs-pool" />
    <span aria-hidden className="hs-fall" />
  </div>
);
const CapTop = () => <img aria-hidden alt="" className="hs-cap hs-cap-top" src={`${DIR}/scroll-top.webp`} width={1420} height={328} loading="lazy" decoding="async" />;
const CapBottom = () => <img aria-hidden alt="" className="hs-cap hs-cap-bot" src={`${DIR}/scroll-bottom.webp`} width={1436} height={282} loading="lazy" decoding="async" />;

/** The house: the mark, what it is, the entry for its two halves, and the line that opens the scroll. One block. */
const House: React.FC = () => (
  <div className="hs-house">
    <LogoText size="panel" color="var(--tea-text)" className="hs-logo" />
    <p className="hs-body hs-what">{HOME_LINE}</p>
    <dl className="hs-entry">
      <dt>tea</dt><dd><span className="hs-dot">·</span><i>leaf and water</i></dd>
      <dt className="hs-gold">jiā</dt><dd><span className="hs-dot">·</span><i>one sound, three pillars…</i></dd>
    </dl>
    <p className="hs-body hs-three">{JIA_LINE}</p>
  </div>
);

/** One meaning on the wall, level with its character: the sound, the word, then what it holds. */
const WallMeaning: React.FC<{ index: number; sheet: Sheet }> = ({ index, sheet }) => (
  <div className="hs-mean" data-mean={index} data-on="false" data-now="false" style={{ top: `${midY(sheet)[index]}%` }}>
    <div className="hs-mean-in">
      <h3><span className="hs-say">jiā</span><span className="hs-title">{FACETS[index].title}</span></h3>
      <p className="hs-body">{FACETS[index].text}</p>
    </div>
  </div>
);

/** How far under its character a phone meaning starts, in the sheet's pixels (Adrian, 2026-12-18: "the word should be lower"). */
const MEAN_DROP = 64;

/** One meaning in ink on the paper, directly under its character and centred on it, over the ghost of the next:
 *  the word, then what it holds. The sound is left to the character above it, so the two read as one. */
const InkMeaning: React.FC<{ index: number; sheet: Sheet }> = ({ index, sheet }) => (
  <div className="hs-over" data-mean={index} data-on="false" data-now="false" style={{ top: `${((sheet.boxes[index][3] + MEAN_DROP) / sheet.h) * 100}%` }}>
    <span aria-hidden className="hs-veil" />
    <div className="hs-ink">
      <h3>{FACETS[index].title}</h3>
      <p>{FACETS[index].text}</p>
    </div>
  </div>
);

/** The closing inscription: it rises, one sentence after another, the first time it is seen. */
const Motto: React.FC = () => {
  const ref = useRef<HTMLParagraphElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <p ref={ref} className={`hs-motto ${seen ? 'hs-in' : ''}`}>{MOTTO.map(m => <span key={m}>{m}</span>)}</p>;
};

/** The email field: underline only, the word join at the end of the line. */
const EmailField: React.FC = () => {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) { setState('error'); return; }
    setState('sending');
    try {
      await api.newsletter.subscribe(trimmed);
      setEmail('');
      setState('done');
    } catch {
      setState('error');
    }
  };

  if (state === 'done') return <p className="hs-done" role="status">you&apos;re on the list.</p>;

  return (
    <form onSubmit={submit} noValidate>
      <input
        type="email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        placeholder="your email"
        disabled={state === 'sending'}
        aria-label="Email address"
        aria-invalid={state === 'error' || undefined}
      />
      <button type="submit" disabled={state === 'sending'} aria-label="Subscribe" className="tap-target">join</button>
      {state === 'error' && <p className="hs-err" role="alert">please enter a valid email.</p>}
    </form>
  );
};

/** The invitation: stay connected, the line, the email, the account. Only for someone not signed in. */
const Invite: React.FC = () => (
  <div className="hs-invite">
    <p className="hs-sc hs-label">stay connected</p>
    <p className="hs-line">it&apos;s nothing without you</p>
    <EmailField />
    <p className="hs-acct">
      <Link to="/signup" className="inline-block py-2 -my-2">Create an account</Link>
      {' · '}
      <Link to="/signin" className="inline-block py-2 -my-2">Sign in</Link>
    </p>
  </div>
);

const LINKS: { label: string; to?: string; href?: string }[] = [
  { label: 'tables', to: '/events' }, { label: 'people', to: '/people' }, { label: 'tea spaces', to: '/tea-houses' },
  { label: 'about', to: '/about' }, { label: 'instagram', href: INSTAGRAM_URL }, { label: 'contact', href: 'mailto:hello@teajia.com' },
];
/** The six links on one line with points between; on a phone the line breaks after the third. The footer is
 *  hidden on the home page, so this is the way out. */
const Links: React.FC = () => (
  <nav aria-label="More from Teajia" className="hs-links hs-sc">
    {LINKS.map((l, i) => (
      <React.Fragment key={l.label}>
        {i > 0 && i !== 3 && <span aria-hidden>·</span>}
        {i === 3 && <span aria-hidden className="hs-brk">·</span>}
        {l.to ? <Link to={l.to} className="py-1">{l.label}</Link> : <a href={l.href} className="py-1">{l.label}</a>}
      </React.Fragment>
    ))}
  </nav>
);

/** The scroll's ending, under its bottom roller. */
const Ending: React.FC<{ signedIn: boolean }> = ({ signedIn }) => (
  <div className="hs-end pb-nav-gap-lg">
    <footer className="hs-foot">
      <Motto />
      <span aria-hidden className="hs-hair" />
      {!signedIn && <Invite />}
      <Links />
    </footer>
  </div>
);

const Desktop: React.FC<{ signedIn: boolean }> = ({ signedIn }) => (
  <div className="hs-desk">
    <div className="hs-track">
      <div className="hs-stage">
        <div className="hs-scroll">
          <span aria-hidden className="hs-halo" />
          <CapTop />
          <CapBottom />
          <Paper src={`${DIR}/scroll-unlit.webp`} srcSet={`${DIR}/scroll-unlit-406.webp 406w, ${DIR}/scroll-unlit.webp 812w`} sheet={NARROW} />
          <div className="hs-rail">{FACETS.map((c, i) => <WallMeaning key={c.zi} index={i} sheet={NARROW} />)}</div>
        </div>
        <House />
      </div>
    </div>
    <Ending signedIn={signedIn} />
  </div>
);

const Phone: React.FC<{ signedIn: boolean }> = ({ signedIn }) => (
  <div className="hs-ph">
    <House />
    <div className="hs-track">
      <div className="hs-stage">
        <div className="hs-scroll">
          <span aria-hidden className="hs-halo" />
          <CapTop />
          <CapBottom />
          <Paper src={`${DIR}/scroll-long-tight.webp`} sheet={LONG}>
            {FACETS.map((c, i) => <InkMeaning key={c.zi} index={i} sheet={LONG} />)}
          </Paper>
        </div>
      </div>
    </div>
    <Ending signedIn={signedIn} />
  </div>
);

/** The house, as a hanging scroll. Always dark: it is a night wall in both themes. */
const HangingScroll: React.FC<{ signedIn: boolean }> = ({ signedIn }) => {
  const reduced = useReducedMotion();
  const wide = useIsWide();
  const layout: Layout = wide ? 'desk' : 'phone';
  const root = useRef<HTMLDivElement>(null);
  useLighting(root, layout, wide ? NARROW : LONG, reduced);
  return (
    <section aria-label="The house" data-layout={layout} className="hs-root dark lining-nums">
      <div ref={root} key={layout} className={`hs-wall ${reduced ? 'hs-still' : ''}`}>
        {layout === 'desk' ? <Desktop signedIn={signedIn} /> : <Phone signedIn={signedIn} />}
        <div aria-hidden className="hs-grain" />
      </div>
    </section>
  );
};

export default HangingScroll;
