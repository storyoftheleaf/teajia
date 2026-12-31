/**
 * Drawing the Wisdom web (Adrian, 2026-12-23: the plate on every page, the whole web as
 * the map; 10:47 he took the rings out, "only two"). Two drawings into an <svg>:
 *
 *  - `drawNight`: every page, tea and shared note at once, lit around where you are;
 *    a tap glides the view to the thing tapped.
 *  - `drawNamed`: places, kinds, grades, named teas and notes in columns, every tie
 *    drawn by its name; tapping a name lights its ties and says them in words.
 *
 * In the named columns the lines carry the meaning: sits in and made in a fine line,
 * is a kind of a double line, found on a dotted line, tastes of a dashed line
 * (wisdomWeb.css).
 */
import { tinyPhoto } from '../../lib/smallShopPhoto';
import { brushName, noteCounts, teasUnder, type NodeKind, type TieKind, type Web } from '../../wisdom/web';

/** How tall a name's tap area is in the columns. */
const HIT_ROW = 22;
const NS = 'http://www.w3.org/2000/svg';
const FONT = "Lora, Georgia, serif";
/** The faces the whole web's names are set in (wisdomWeb.css), so they measure true. */
const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const DISPLAY = "'Cormorant Garamond', Georgia, serif";

type Attrs = Record<string, string | number>;
function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs, parent?: Element | null, text?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const key of Object.keys(attrs)) node.setAttribute(key, String(attrs[key]));
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}
function clear(node: Element) { while (node.firstChild) node.removeChild(node.firstChild); }

let measure: CanvasRenderingContext2D | null = null;
/** How wide a word is in a face, before it is drawn. */
export function tw(text: string, size: number, font = FONT): number {
  if (!measure) measure = document.createElement('canvas').getContext('2d');
  if (!measure) return text.length * size * 0.5;
  measure.font = `${size}px ${font}`;
  return measure.measureText(text).width;
}
function fit(text: string, size: number, maxW: number): string {
  if (tw(text, size) <= maxW) return text;
  let cut = text;
  while (cut.length > 1 && tw(`${cut}…`, size) > maxW) cut = cut.slice(0, -1);
  return `${cut.replace(/[\s,]+$/, '')}…`;
}
export function listWords(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** A tie's line: kind is two strokes (the double line); the rest one stroke by class. */
function tiePath(parent: Element, d: string, kind: TieKind): Element {
  if (kind === 'kind') {
    const g = el('g', { class: 'tie t-kind' }, parent);
    el('path', { d, class: 'o', fill: 'none' }, g);
    el('path', { d, class: 'i', fill: 'none' }, g);
    return g;
  }
  return el('path', { d, class: `tie t-${kind === 'made' || kind === 'grown' || kind === 'plant' || kind === 'bred' ? 'sits' : kind}` }, parent);
}
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const m = (x1 + x2) / 2;
  return `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
}

export const TIE_KEY: Array<[TieKind, string]> = [['sits', 'sits in'], ['kind', 'is a kind of'], ['found', 'found on'], ['tastes', 'tastes of']];

/** A short sample of a tie's line, for the key and the switches. */
export function drawSample(svg: SVGSVGElement, kind: TieKind) {
  clear(svg);
  svg.setAttribute('viewBox', '0 0 34 10');
  tiePath(svg, 'M1 5H33', kind);
}

// ─── The ties of one thing, by their names ─────────────────────────────────

export interface Group { cap: string; kind: TieKind; ids: string[]; more?: number }

const byLabel = (web: Web) => (a: string, b: string) => web.N.get(a)!.label.localeCompare(web.N.get(b)!.label);

export function groupsFor(web: Web, id: string, opts: { allTeas?: boolean; maxTeas?: number } = {}): Group[] {
  const node = web.N.get(id);
  if (!node) return [];
  const groups: Group[] = [];
  const outE = (k: TieKind) => web.E.filter(tie => tie.a === id && tie.k === k);
  const inE = (k: TieKind) => web.E.filter(tie => tie.b === id && tie.k === k);
  const isTea = (other: string) => web.N.get(other)?.kind === 'tea';
  const sort = byLabel(web);
  const push = (cap: string, kind: TieKind, ids: string[]) => { if (ids.length) groups.push({ cap, kind, ids }); };
  push('sits in', 'sits', outE('sits').map(tie => tie.b));
  push('made in', 'made', outE('made').map(tie => tie.b));
  push('grows in', 'grown', outE('grown').map(tie => tie.b));
  push('comes from', 'bred', outE('bred').map(tie => tie.b));
  push('its plant', 'plant', outE('plant').map(tie => tie.b));
  push('is a kind of', 'kind', outE('kind').map(tie => tie.b));
  push('found on', 'found', outE('found').map(tie => tie.b).filter(other => !isTea(other)));
  push(node.kind === 'tea' ? 'found on it' : 'carries', 'found', inE('found').map(tie => tie.a));
  push('holds', 'sits', inE('sits').map(tie => tie.a).filter(other => !isTea(other)).sort(sort));
  push('parent of', 'bred', inE('bred').map(tie => tie.a).sort(sort));
  push('plants from here', 'grown', inE('grown').map(tie => tie.a).sort(sort));
  push('made here', 'made', inE('made').map(tie => tie.a).sort(sort));
  // A place also shows the places beside it, so a quiet one still opens onto its neighbours.
  if (node.kind === 'place' && node.parent) {
    push('beside it', 'sits', [...web.N.values()].filter(other => other.kind === 'place' && other.parent === node.parent && other.id !== id).map(other => other.id).sort(sort).slice(0, 6));
  }
  if (node.kind === 'plant' && node.parent) {
    push('plants beside it', 'grown', [...web.N.values()].filter(other => other.kind === 'plant' && other.parent === node.parent && other.id !== id).map(other => other.id).sort(sort).slice(0, 6));
  }
  push('kinds of it', 'kind', inE('kind').map(tie => tie.a).filter(other => !isTea(other)).sort(sort));
  let notes: string[] = [];
  if (node.kind === 'tea') notes = outE('tastes').map(tie => tie.b);
  else if (node.kind !== 'note') {
    const counts = noteCounts(web, id);
    notes = [...counts.keys()].filter(word => web.N.has(`n:${word}`))
      .sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b)).slice(0, 6).map(word => `n:${word}`);
  }
  push('tastes of', 'tastes', notes);
  let teas: string[] = [];
  let kind: TieKind = 'sits';
  let cap = 'teas from here';
  if (node.kind === 'place') teas = teasUnder(web, id);
  else if (node.kind === 'type' || node.kind === 'family' || node.kind === 'named') { teas = teasUnder(web, id); kind = 'kind'; cap = 'teas'; }
  else if (node.kind === 'plant') { teas = teasUnder(web, id); kind = 'plant'; cap = 'teas from this plant'; }
  else if (node.kind === 'grade') { teas = outE('found').map(tie => tie.b).filter(isTea); kind = 'found'; cap = 'teas that carry it'; }
  else if (node.kind === 'note') { teas = inE('tastes').map(tie => tie.a); kind = 'tastes'; cap = 'tasted in'; }
  teas.sort(sort);
  const cut = opts.maxTeas ?? 8;
  if (teas.length > cut + 1 && !opts.allTeas) groups.push({ cap, kind, ids: teas.slice(0, cut), more: teas.length - cut });
  else push(cap, kind, teas);
  return groups;
}

// ─── Where everything sits in the web ──────────────────────────────────────

interface Layout { ids: string[]; ix: Map<string, number>; ed: Array<[number, number]>; deg: Float64Array; u: number[]; v: number[] }
const layouts = new WeakMap<Web, Layout>();

/** A force layout of everything, seeded the same way each time so it never jumps. */
function layoutWeb(web: Web): Layout {
  const known = layouts.get(web);
  if (known) return known;
  const ids = [...web.N.keys()];
  const n = ids.length;
  const ix = new Map(ids.map((id, i) => [id, i]));
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  ids.forEach((_, i) => { const a = i * 2.399963; const r = 0.12 + 0.36 * Math.sqrt((i + 0.5) / n); x[i] = Math.cos(a) * r; y[i] = Math.sin(a) * r; });
  const ed = web.E.filter(tie => ix.has(tie.a) && ix.has(tie.b)).map(tie => [ix.get(tie.a)!, ix.get(tie.b)!] as [number, number]);
  const deg = new Float64Array(n);
  for (const [a, b] of ed) { deg[a] += 1; deg[b] += 1; }
  const k = 0.075;
  let temp = 0.08;
  for (let it = 0; it < 420; it += 1) {
    const fx = new Float64Array(n);
    const fy = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        let ddx = x[i] - x[j]; let ddy = y[i] - y[j]; let d2 = ddx * ddx + ddy * ddy;
        if (d2 < 1e-6) { ddx = 0.001 * (i - j); ddy = 0.001; d2 = 1e-6; }
        const f = (k * k) / d2;
        fx[i] += ddx * f; fy[i] += ddy * f; fx[j] -= ddx * f; fy[j] -= ddy * f;
      }
    }
    for (const [a, b] of ed) {
      const ddx = x[a] - x[b]; const ddy = y[a] - y[b]; const d = Math.sqrt(ddx * ddx + ddy * ddy) || 1e-3; const f = (d / k) * 0.9;
      fx[a] -= ddx * f; fy[a] -= ddy * f; fx[b] += ddx * f; fy[b] += ddy * f;
    }
    for (let i = 0; i < n; i += 1) {
      fx[i] -= x[i] * (deg[i] ? 0.9 : 2.4); fy[i] -= y[i] * (deg[i] ? 0.9 : 2.4);
      const m = Math.sqrt(fx[i] * fx[i] + fy[i] * fy[i]) || 1e-9; const s = Math.min(m, temp) / m;
      x[i] += fx[i] * s; y[i] += fy[i] * s;
    }
    temp *= 0.992;
  }
  let x0 = 1e9; let x1 = -1e9; let y0 = 1e9; let y1 = -1e9;
  for (let i = 0; i < n; i += 1) { x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]); y0 = Math.min(y0, y[i]); y1 = Math.max(y1, y[i]); }
  const layout = { ids, ix, ed, deg, u: Array.from(x, value => (value - x0) / (x1 - x0 || 1)), v: Array.from(y, value => (value - y0) / (y1 - y0 || 1)) };
  layouts.set(web, layout);
  return layout;
}

// ─── The whole web, glowing over where you are ──────────────────────────────

/** Where the band last looked, so a walk glides from there instead of jumping. */
const lastBox = new WeakMap<SVGSVGElement, number[]>();
const SPAN = 2000;

/**
 * The whole web, lit around `at` and its trail (Adrian picked it as the map,
 * 2026-12-23). Teas are their photographs, types their dry leaf, places
 * their characters; the families sit behind as large faint characters. A tap goes to `onTap`.
 */
export interface NightOptions {
  /** The thing whose plate is open: it and its ties light up too. */
  picked?: string | null;
  /** Where the view goes: onto where you stand, onto the picked thing, or stays where the hand left it. */
  frame?: 'at' | 'picked' | 'keep';
  /** Screen pixels on the right that a panel covers, so the view centres in what is left. */
  cover?: number;
  /** A double tap walks there. */
  onWalk?: (id: string) => void;
}

export function drawNight(svg: SVGSVGElement, web: Web, at: string, trail: string[], size: { width: number; height: number }, onTap: (id: string) => void, opts: NightOptions = {}) {
  clear(svg);
  const L = layoutWeb(web);
  const P = (id: string) => { const i = L.ix.get(id)!; return { x: L.u[i] * SPAN * 1.6, y: L.v[i] * SPAN }; };
  if (!L.ix.has(at)) return;
  const picked = opts.picked && L.ix.has(opts.picked) ? opts.picked : null;
  const near = new Set([at, ...trail]);
  for (const group of groupsFor(web, at)) group.ids.forEach(id => near.add(id));
  if (picked) { near.add(picked); for (const group of groupsFor(web, picked)) group.ids.forEach(id => near.add(id)); }
  const lit = new Set(trail.filter(id => L.ix.has(id)));
  lit.add(at);
  const pts = [...near].filter(id => L.ix.has(id)).map(P);
  const aspect = size.width / size.height;
  let w = Math.max(Math.max(...pts.map(p => p.x)) - Math.min(...pts.map(p => p.x)) + 260, 900);
  let h = Math.max(Math.max(...pts.map(p => p.y)) - Math.min(...pts.map(p => p.y)) + 200, 420);
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  /** A phone shows less of the web, closer up, so names keep apart; the rest is a tap away. */
  if (size.width < 640) { w = Math.min(w, 560); h = w / aspect; }
  const before = lastBox.get(svg);
  const frame = before ? (opts.frame ?? 'at') : 'at';
  if (frame !== 'at') { w = before![2]; h = w / aspect; }
  const f = P(frame === 'picked' && picked ? picked : at);
  const shift = ((opts.cover ?? 0) / 2) * (w / size.width);
  const box = frame === 'keep' ? [before![0], before![1], w, h] : [f.x - w / 2 + shift, f.y - h / 2, w, h];
  const k = w / size.width;
  /** Close in, every name that has room is written; far out, only those near where you are. */
  const zoomed = k < 0.8;
  svg.style.setProperty('--k', String(k));
  const defs = el('defs', {}, svg);
  const glow = el('radialGradient', { id: 'web-glow' }, defs);
  el('stop', { offset: 0, class: 'glow-in' }, glow);
  el('stop', { offset: 1, class: 'glow-out' }, glow);
  el('circle', { cx: f.x, cy: f.y, r: 260 * Math.max(1, k * 0.6), fill: 'url(#web-glow)' }, svg);
  for (const [family, cn] of FAMILY_BRUSH) {
    const teas = teasUnder(web, family).filter(id => L.ix.has(id)).map(P);
    if (!teas.length) continue;
    el('text', { x: teas.reduce((s, p) => s + p.x, 0) / teas.length, y: teas.reduce((s, p) => s + p.y, 0) / teas.length, class: 'night-family' }, svg, cn);
  }
  const gE = el('g', {}, svg);
  for (const tie of web.E) {
    if (!L.ix.has(tie.a) || !L.ix.has(tie.b)) continue;
    const p = P(tie.a); const q = P(tie.b);
    const on = (lit.has(tie.a) && lit.has(tie.b)) || tie.a === at || tie.b === at || (picked !== null && (tie.a === picked || tie.b === picked));
    const close = near.has(tie.a) && near.has(tie.b);
    // Far from where you are, a tea's own ties and the taste ties stay undrawn, so the
    // lines that remain cross less (Adrian, 12:50: "overlapping happens less").
    if (!on && !close && (tie.k === 'tastes' || web.N.get(tie.a)!.kind === 'tea' || web.N.get(tie.b)!.kind === 'tea')) continue;
    el('path', { class: `night-tie${tie.k === 'tastes' ? ' is-taste' : ''}${on ? ' on' : close ? ' near' : ''}`, d: `M${p.x} ${p.y}Q${(p.x + q.x) / 2 + (q.y - p.y) * 0.12} ${(p.y + q.y) / 2 - (q.x - p.x) * 0.12} ${q.x} ${q.y}` }, gE);
  }
  const gN = el('g', {}, svg);
  let patterns = 0;
  /** Names already written, so a crowded tea's name gives way instead of overlapping. */
  const taken: Array<[number, number, number, number]> = [];
  const free = (x: number, y: number, text: string, size: number, font: string, spacing = 0) => {
    const half = (tw(text, size, font) + text.length * size * spacing) / 2;
    const box: [number, number, number, number] = [x - half, y - size, x + half, y + size * 0.25];
    if (taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return false;
    taken.push(box); return true;
  };
  const first = (id: string) => (id === at || id === picked ? 0 : near.has(id) ? 1 : web.N.get(id)!.kind === 'tea' ? 3 : 2);
  const drawn = new Map<string, SVGGElement>();
  for (const id of [...L.ids].sort((a, b) => first(a) - first(b))) {
    const node = web.N.get(id)!;
    const p = P(id);
    const here = id === at || id === picked; const close = near.has(id);
    const g = el('g', { class: `night-node k-${node.kind}${close ? ' near' : ''}${here ? ' here' : ''}`, transform: `translate(${p.x} ${p.y})` });
    drawn.set(id, g);
    if (node.kind === 'place') {
      const brush = brushName(node);
      const fs = (node.parent ? 22 : 34) * Math.max(1, k * 0.8);
      if (here) el('circle', { r: fs * 1.3, class: 'night-halo' }, g);
      if (brush) el('text', { y: fs * 0.35, 'font-size': fs, class: 'night-brush' }, g, brush);
      else el('circle', { r: 3 * k, class: 'night-dot' }, g);
      if ((close || zoomed) && free(p.x, p.y + fs * 0.35 + 14 * k, node.short, 10 * k, SANS, 0.06)) el('text', { y: fs * 0.35 + 14 * k, class: 'night-sub' }, g, node.short);
      else el('title', {}, g, node.short);
    } else if (node.kind === 'plant') {
      const brush = brushName(node);
      const fs = 15 * Math.max(1, k * 0.8);
      const r = fs * 1.25 * (here ? 1.35 : 1);
      if (here) el('circle', { r: r + 12 * k, class: 'night-halo' }, g);
      el('circle', { r, class: 'night-disc night-plant' }, g);
      if (brush) el('text', { y: fs * 0.35, 'font-size': fs, class: 'night-brush' }, g, [...brush].slice(0, 2).join(''));
      if ((close || zoomed) && free(p.x, p.y + r + 13 * k, node.short, 10 * k, SANS, 0.06)) el('text', { y: r + 13 * k, class: 'night-sub' }, g, node.short);
      else el('title', {}, g, node.short);
    } else if (node.kind === 'note') {
      el('circle', { r: 2.5 * k, class: 'night-dot' }, g);
      if (close) el('text', { x: 6 * k, y: 3 * k, class: 'night-note' }, g, node.label);
    } else {
      const r = ({ family: 24, type: 16, named: 13, grade: 8, tea: 12 } as Record<string, number>)[node.kind] * (here ? 1.5 : 1) * Math.max(1, k * 0.7);
      if (here) el('circle', { r: r + 14 * k, class: 'night-halo' }, g);
      let fill = '';
      const face = node.photo ?? node.leaf;
      if (face) {
        fill = photoFill(defs, `night-p${patterns += 1}`, tinyPhoto(face));
      }
      el('circle', { r, class: 'night-disc', ...(fill ? { fill } : {}) }, g);
      const family = node.kind === 'family';
      const named = family || close || zoomed;
      if (named && free(p.x, p.y + r + 14 * k, node.short, (family ? 16 : 11) * k, family ? DISPLAY : SANS)) el('text', { y: r + 14 * k, class: 'night-label' }, g, node.short);
      else if (named) el('title', {}, g, node.short);
    }
    if (node.kind === 'tea' && !close && !zoomed) continue;
    g.setAttribute('tabindex', close || node.kind !== 'tea' ? '0' : '-1');
    if (opts.onWalk) { const walk = opts.onWalk; g.addEventListener('dblclick', () => walk(id)); }
    g.setAttribute('role', 'link');
    g.setAttribute('aria-label', node.label);
    g.addEventListener('click', () => onTap(id));
    g.addEventListener('keydown', event => { if ((event as KeyboardEvent).key === 'Enter') onTap(id); });
  }
  // Names are claimed in order of importance, but the web is painted in its own order.
  for (const id of L.ids) gN.appendChild(drawn.get(id)!);
  if (frame === 'keep') { lastBox.set(svg, box); svg.setAttribute('viewBox', box.join(' ')); } else glide(svg, box);
}

/** The widest and closest the hand may take the view. */
const MIN_W = 220;
const MAX_W = SPAN * 2.4;

/** Moves the view to `box` at once, keeping names their size on screen. */
function setView(svg: SVGSVGElement, box: number[]) {
  lastBox.set(svg, box);
  svg.setAttribute('viewBox', box.join(' '));
  const width = svg.getBoundingClientRect().width || 1;
  svg.style.setProperty('--k', String(box[2] / width));
}

/** Zooms the view by `factor` about a point given in screen pixels inside the svg (the middle when left out). */
export function zoomNight(svg: SVGSVGElement, factor: number, at?: { x: number; y: number }) {
  const box = lastBox.get(svg);
  if (!box) return;
  const rect = svg.getBoundingClientRect();
  const w = Math.min(MAX_W, Math.max(MIN_W, box[2] / factor));
  const h = w * (box[3] / box[2]);
  const px = (at?.x ?? rect.width / 2) / rect.width; const py = (at?.y ?? rect.height / 2) / rect.height;
  const next = [box[0] + (box[2] - w) * px, box[1] + (box[3] - h) * py, w, h];
  setView(svg, next);
}

/**
 * Drag to move the whole web, pinch or scroll to come closer (Adrian, 11:34: "much more full
 * screen"). A drag never counts as a tap. `onSettle` runs once the hand has stopped, so the
 * names can be written again for the new closeness.
 */
export function panZoomNight(svg: SVGSVGElement, onSettle: () => void): () => void {
  const down = new Map<number, { x: number; y: number }>();
  let moved = false;
  let pinch = 0;
  let settle = 0;
  const later = () => { window.clearTimeout(settle); settle = window.setTimeout(onSettle, 220); };
  const local = (event: { clientX: number; clientY: number }) => { const r = svg.getBoundingClientRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; };
  const onDown = (event: PointerEvent) => {
    down.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (down.size === 1) moved = false;
    if (down.size === 2) { const [a, b] = [...down.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  };
  const onMove = (event: PointerEvent) => {
    const last = down.get(event.pointerId);
    const box = lastBox.get(svg);
    if (!last || !box) return;
    const dx = event.clientX - last.x; const dy = event.clientY - last.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    down.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (down.size === 2) {
      const [a, b] = [...down.values()];
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomNight(svg, span / pinch, local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
      pinch = span;
    } else {
      const scale = box[2] / (svg.getBoundingClientRect().width || 1);
      setView(svg, [box[0] - dx * scale, box[1] - dy * scale, box[2], box[3]]);
    }
    later();
  };
  const onUp = (event: PointerEvent) => { down.delete(event.pointerId); if (down.size < 2) pinch = 0; };
  const onClick = (event: MouseEvent) => { if (moved) { event.stopPropagation(); event.preventDefault(); moved = false; } };
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    zoomNight(svg, Math.exp(-event.deltaY * 0.0015), local(event));
    later();
  };
  svg.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  svg.addEventListener('click', onClick, true);
  svg.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    window.clearTimeout(settle);
    svg.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    svg.removeEventListener('click', onClick, true);
    svg.removeEventListener('wheel', onWheel);
  };
}

const FAMILY_BRUSH: Array<[string, string]> = [['puer', '普洱'], ['oolong', '烏龍'], ['red', '紅茶'], ['dark', '黑茶'], ['white', '白茶'], ['green', '綠茶']];

/** Moves the band's view to `to` over most of a second, from wherever it last was. */
function glide(svg: SVGSVGElement, to: number[]) {
  const from = lastBox.get(svg);
  lastBox.set(svg, to);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!from || reduce) { svg.setAttribute('viewBox', to.join(' ')); return; }
  const start = performance.now(); const D = 900;
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / D); const e = ease(t);
    if (lastBox.get(svg) !== to) return;
    svg.setAttribute('viewBox', from.map((v, i) => v + (to[i] - v) * e).join(' '));
    if (t < 1) requestAnimationFrame(step);
  };
  svg.setAttribute('viewBox', from.join(' '));
  requestAnimationFrame(step);
}

/** The whole of a disc's bounding box, in the pattern's own units. */
const WHOLE = { width: 1, ['height']: 1 } as const;

/** A photo cut to fill a disc: returns the fill to give the circle. */
function photoFill(defs: SVGDefsElement, id: string, href: string): string {
  const pattern = el('pattern', { id, ...WHOLE, patternContentUnits: 'objectBoundingBox' }, defs);
  el('image', { href, ...WHOLE, preserveAspectRatio: 'xMidYMid slice' }, pattern);
  return `url(#${id})`;
}

// ─── Named ties: every tie by its name, in columns ─────────────────────────

/** The page-level ties (no teas), with notes tied to the places and types whose teas taste of them. */
function pageTies(web: Web): Array<{ a: string; b: string; k: TieKind }> {
  const ties = web.E.filter(tie => web.N.get(tie.a)!.kind !== 'tea' && web.N.get(tie.b)!.kind !== 'tea').map(tie => ({ a: tie.a, b: tie.b, k: tie.k }));
  const seen = new Set<string>();
  for (const facts of web.teas.values()) {
    for (const word of Object.keys(facts.words)) {
      if (!web.N.has(`n:${word}`)) continue;
      for (const owner of [...facts.typeIds, ...facts.placeIds]) {
        const key = `${owner}|${word}`;
        if (!seen.has(key)) { seen.add(key); ties.push({ a: owner, b: `n:${word}`, k: 'tastes' }); }
      }
    }
  }
  return ties;
}

/** The ties of one thing said in words: "Ginseng aroma is found on Sheng and Shou." */
export function sayTies(web: Web, id: string): string {
  const node = web.N.get(id);
  if (!node) return '';
  const ties = pageTies(web);
  const label = (other: string) => web.N.get(other)!.label;
  const out = (k: TieKind) => ties.filter(tie => tie.a === id && tie.k === k).map(tie => label(tie.b));
  const inc = (k: TieKind) => ties.filter(tie => tie.b === id && tie.k === k).map(tie => label(tie.a));
  const parts: string[] = [];
  let words: string[];
  if ((words = out('sits')).length) parts.push(`sits in ${listWords(words)}`);
  if ((words = out('made')).length) parts.push(`is made in ${listWords(words)}`);
  if ((words = out('kind')).length) parts.push(`is a kind of ${listWords(words)}`);
  if ((words = out('found')).length) parts.push(`is found on ${listWords(words)}`);
  if ((words = out('grown')).length) parts.push(`grows in ${listWords(words)}`);
  if ((words = out('bred')).length) parts.push(`comes from ${listWords(words)}`);
  if ((words = inc('sits')).length) parts.push(`holds ${listWords(words)}`);
  if ((words = inc('made')).length) parts.push(`is home to ${listWords(words)}`);
  if ((words = inc('grown')).length) parts.push(`grows the plants ${listWords(words)}`);
  if ((words = inc('bred')).length) parts.push(`is parent of ${listWords(words)}`);
  if ((words = inc('kind')).length) parts.push(`has the kinds ${listWords(words)}`);
  if ((words = inc('found')).length) parts.push(`carries ${listWords(words)}`);
  if ((words = out('tastes')).length) parts.push(`tastes of ${listWords(words)}`);
  if ((words = inc('tastes')).length) parts.push(`is tasted in ${listWords(words)}`);
  return parts.length ? `${node.label} ${parts.join('; ')}.` : `${node.label} has no ties yet.`;
}

export interface NamedOptions {
  width: number;
  selected: string | null;
  hidden: Set<TieKind>;
  onSelect: (id: string | null) => void;
}

/** Draws the columns and every page-level tie between them. */
export function drawNamed(svg: SVGSVGElement, web: Web, opts: NamedOptions) {
  // A redraw replaces every name, so the keyboard's place is put back after it.
  const focused = svg.contains(document.activeElement) ? document.activeElement!.getAttribute('aria-label') : null;
  clear(svg);
  const W = opts.width;
  const wide = W >= 820;
  const FS = wide ? 14 : 12.5;
  const IND = wide ? 16 : 11;
  const ties = pageTies(web);
  const sort = byLabel(web);
  const kids = (id: string, kinds: NodeKind[]) => web.E
    .filter(tie => tie.b === id && !tie.derived && (tie.k === 'sits' || tie.k === 'kind') && kinds.includes(web.N.get(tie.a)!.kind))
    .map(tie => tie.a).sort(sort);
  const rowsPlace: Array<{ id: string; d: number }> = [];
  const walkPlaces = (id: string, d: number) => { rowsPlace.push({ id, d }); kids(id, ['place']).forEach(child => walkPlaces(child, d + 1)); };
  [...web.N.values()].filter(node => node.kind === 'place' && !node.parent).map(node => node.id).sort(sort).forEach(root => walkPlaces(root, 0));
  const rowsType: Array<{ id: string; d: number }> = [];
  [...web.N.values()].filter(node => node.kind === 'family').map(node => node.id).sort(sort)
    .forEach(family => { rowsType.push({ id: family, d: 0 }); kids(family, ['type']).forEach(type => rowsType.push({ id: type, d: 1 })); });
  const tIndex = new Map(rowsType.map((row, i) => [row.id, i]));
  const rank = (id: string) => { const xs = ties.filter(tie => tie.a === id && tIndex.has(tie.b)).map(tie => tIndex.get(tie.b)!); return xs.length ? Math.min(...xs) + (xs.length > 1 ? 0.5 : 0) : 99; };
  const gsort = (a: string, b: string) => rank(a) - rank(b) || sort(a, b);
  const rowsGrade = [...web.N.values()].filter(node => node.kind === 'grade').map(node => node.id).sort(gsort).map(id => ({ id, d: 0 }));
  const rowsNamed = [...web.N.values()].filter(node => node.kind === 'named').map(node => node.id).sort(gsort).map(id => ({ id, d: 0 }));
  const rowsPlant = [...web.N.values()].filter(node => node.kind === 'plant').map(node => node.id).sort(sort).map(id => ({ id, d: 0 }));
  const rowsNote = web.shared.slice(0, 30).map(word => ({ id: `n:${word}`, d: 0 }));
  interface Pos { id: string; x: number; y: number; label: string; L: number; R: number; d: number; col: number }
  const pos = new Map<string, Pos>();
  const caps: Array<{ x: number; y: number; t: string }> = [];
  const band = (rows: Array<{ id: string; d: number }>, x: number, y0: number, height: number, cap: string, maxStep: number, maxW: number) => {
    caps.push({ x, y: y0, t: cap });
    const step = rows.length ? Math.min(maxStep, (height - 26) / rows.length) : 0;
    rows.forEach((row, i) => {
      const node = web.N.get(row.id)!;
      const tx = x + row.d * IND;
      const mw = maxW - row.d * IND;
      const label = fit(wide && tw(node.label, FS) <= mw ? node.label : node.short, FS, mw);
      pos.set(row.id, { id: row.id, x: tx, y: y0 + 26 + step * (i + 0.5), label, L: tx - 8, R: tx + tw(label, FS) + 8, d: row.d, col: x });
    });
    return y0 + 26 + step * rows.length;
  };
  let H: number;
  if (wide) {
    const RH = 22;
    const body = Math.max(rowsPlace.length, rowsType.length) * RH + 26;
    const xN = W * 0.335; const xT = W * 0.53; const xG = W * 0.795;
    band(rowsPlace, 0, 0, body, 'Places', RH, xN - 70);
    const nEnd = band(rowsNote, xN, 0, body * 0.42, 'Notes from the cup', 44, xT - xN - 80);
    band(rowsPlant, xN, nEnd + 18, body - nEnd - 18, 'Tea plants', 40, xT - xN - 80);
    band(rowsType, xT, 0, body, 'Families and types', 40, xG - xT - 60);
    const gEnd = band(rowsGrade, xG, 0, body * 0.74, 'Grades, marks and aromas', 40, W - xG);
    band(rowsNamed, xG, gEnd + 18, body - gEnd - 18, 'Named teas', 40, W - xG);
    H = body + 6;
  } else {
    const RH = 25; const xR = W * 0.58; const lw = xR - 60;
    const tEnd = band(rowsType, 0, 0, rowsType.length * RH + 26, 'Families and types', RH, lw);
    const gEnd = band(rowsGrade, xR, 0, tEnd * 0.76, 'Grades and aromas', 40, W - xR);
    band(rowsNamed, xR, gEnd + 14, tEnd - gEnd - 14, 'Named teas', 40, W - xR);
    const pEnd = band(rowsPlace, 0, tEnd + 26, rowsPlace.length * RH + 26, 'Places', RH, lw);
    const nEnd = band(rowsNote, xR, tEnd + 26, (pEnd - tEnd - 26) * 0.42, 'Notes from the cup', 52, W - xR);
    band(rowsPlant, xR, nEnd + 14, pEnd - nEnd - 14, 'Tea plants', 40, W - xR);
    H = pEnd + 6;
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('height', String(H));
  svg.setAttribute('class', [...opts.hidden].map(kind => `hide-${kind}`).join(' '));
  const gT = el('g', {}, svg);
  const gL = el('g', {}, svg);
  const gutter = new Map<number, number>();
  for (const p of pos.values()) gutter.set(p.col, Math.max(gutter.get(p.col) ?? 0, p.R));
  const selected = opts.selected;
  const near = new Set<string>();
  for (const tie of ties) {
    const a = pos.get(tie.a); const b = pos.get(tie.b);
    if (!a || !b) continue;
    let d: string;
    if (a.col === b.col) d = `M${b.x + 5} ${b.y + FS * 0.6}V${a.y}H${a.x - 5}`;
    else { const l = a.col < b.col ? a : b; const r = l === a ? b : a; const g = gutter.get(l.col)!; d = `M${l.R} ${l.y}H${g}${curve(g, l.y, r.L, r.y).replace(/^M[^C]*/, '')}`; }
    const line = tiePath(gT, d, tie.k);
    const on = selected && (tie.a === selected || tie.b === selected);
    if (on) { line.classList.add('on'); near.add(tie.a); near.add(tie.b); }
    else if (selected) line.classList.add('dim');
  }
  for (const cap of caps) el('text', { x: cap.x, y: cap.y + 12, class: 'cap-t' }, gL, cap.t);
  for (const p of pos.values()) {
    const node = web.N.get(p.id)!;
    const g = el('g', { class: `lab${p.id === selected ? ' sel' : selected && !near.has(p.id) ? ' dim' : ''}` }, gL);
    const big = node.kind === 'family' || (node.kind === 'place' && p.d === 0);
    el('text', { x: p.x, y: p.y + FS * 0.34, 'font-size': FS + (big ? 1 : 0) }, g, p.label);
    const hit = el('rect', { class: 'hit', x: p.x - 6, y: p.y - 11, width: Math.max(p.R - p.x + 4, 44), height: HIT_ROW, role: 'button', tabindex: 0, 'aria-label': node.label, 'aria-pressed': String(p.id === selected) }, g);
    const pick = (event: Event) => { event.stopPropagation(); opts.onSelect(selected === p.id ? null : p.id); };
    hit.addEventListener('click', pick);
    hit.addEventListener('keydown', event => {
      const { key } = event as KeyboardEvent;
      if (key !== 'Enter' && key !== ' ') return;
      event.preventDefault();
      pick(event);
    });
    if (focused === node.label) hit.focus({ preventScroll: true });
  }
  // The empty ground only lets go of a name; with none chosen it must not add a history step.
  svg.onclick = () => { if (selected) opts.onSelect(null); };
}

