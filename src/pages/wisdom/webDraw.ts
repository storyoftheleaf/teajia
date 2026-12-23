/**
 * Drawing the Wisdom web, ported from the pictures Adrian picked (2026-12-23 02:42:
 * "Number two and the whole web is much nicer"; "Number one and the named ties are
 * pretty good too"). Three drawings into an <svg>, each sized to its box:
 *
 *  - `drawClose`: one thing in a pill, its named ties curving out to either side
 *    (stacked under a stem on a phone). Used by the map and every page's corner.
 *  - `drawWhole`: every page, tea and shared note at once, the walked path in gold.
 *  - `drawNamed`: places, kinds, grades, named teas and notes in columns, every tie
 *    drawn by its name; tapping a name lights its ties and says them in words.
 *
 * Lines carry the meaning: sits in and made in are a fine line, is a kind of a double
 * line, found on a dotted line, tastes of a dashed line (wisdomWeb.css).
 */
import { KIND_WORD, noteCounts, teasUnder, type NodeKind, type TieKind, type Web } from '../../wisdom/web';

/** How tall a name's tap area is in the columns. */
const HIT_ROW = 22;
const NS = 'http://www.w3.org/2000/svg';
const FONT = "Lora, Georgia, serif";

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
function tw(text: string, size: number): number {
  if (!measure) measure = document.createElement('canvas').getContext('2d');
  if (!measure) return text.length * size * 0.5;
  measure.font = `${size}px ${FONT}`;
  return measure.measureText(text).width;
}
function fit(text: string, size: number, maxW: number): string {
  if (tw(text, size) <= maxW) return text;
  let cut = text;
  while (cut.length > 1 && tw(`${cut}…`, size) > maxW) cut = cut.slice(0, -1);
  return `${cut.replace(/[\s,]+$/, '')}…`;
}
function wrap(text: string, size: number, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (tw(next, size) <= maxW || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = fit(lines.slice(maxLines - 1).join(' '), size, maxW);
    return kept;
  }
  return lines.map(each => fit(each, size, maxW));
}
const SHORT_CAP: Record<string, string> = { 'teas that carry it': 'teas', 'teas from here': 'teas', 'kinds of it': 'kinds', 'is a kind of': 'kind of', 'found on it': 'found on' };

/** A small capitals caption cut to fit its room (the tracking adds about a seventh). */
function fitCap(text: string, maxW: number): string {
  const width = (value: string) => tw(value.toUpperCase(), 10.5) * 1.18;
  if (width(text) <= maxW) return text;
  const short = SHORT_CAP[text];
  if (short && width(short) <= maxW) return short;
  let cut = text;
  while (cut.length > 1 && width(`${cut}…`) > maxW) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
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
  return el('path', { d, class: `tie t-${kind === 'made' ? 'sits' : kind}` }, parent);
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

// ─── Close ties around one thing ────────────────────────────────────────────

interface Group { cap: string; kind: TieKind; ids: string[]; more?: number }

const byLabel = (web: Web) => (a: string, b: string) => web.N.get(a)!.label.localeCompare(web.N.get(b)!.label);

export function groupsFor(web: Web, id: string, opts: { allTeas?: boolean; maxTeas?: number; maxNotes?: number } = {}): Group[] {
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
  push('is a kind of', 'kind', outE('kind').map(tie => tie.b));
  push('found on', 'found', outE('found').map(tie => tie.b).filter(other => !isTea(other)));
  push(node.kind === 'tea' ? 'found on it' : 'carries', 'found', inE('found').map(tie => tie.a));
  push('holds', 'sits', inE('sits').map(tie => tie.a).filter(other => !isTea(other)).sort(sort));
  push('made here', 'made', inE('made').map(tie => tie.a).sort(sort));
  // A place also shows the places beside it, so a quiet one still opens onto its neighbours.
  if (node.kind === 'place' && node.parent) {
    push('beside it', 'sits', [...web.N.values()].filter(other => other.kind === 'place' && other.parent === node.parent && other.id !== id).map(other => other.id).sort(sort).slice(0, 6));
  }
  push('kinds of it', 'kind', inE('kind').map(tie => tie.a).filter(other => !isTea(other)).sort(sort));
  let notes: string[] = [];
  if (node.kind === 'tea') notes = outE('tastes').map(tie => tie.b);
  else if (node.kind !== 'note') {
    const counts = noteCounts(web, id);
    notes = [...counts.keys()].filter(word => web.N.has(`n:${word}`))
      .sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b)).slice(0, opts.maxNotes ?? 6).map(word => `n:${word}`);
  }
  push('tastes of', 'tastes', notes);
  let teas: string[] = [];
  let kind: TieKind = 'sits';
  let cap = 'teas from here';
  if (node.kind === 'place') teas = teasUnder(web, id);
  else if (node.kind === 'type' || node.kind === 'family' || node.kind === 'named') { teas = teasUnder(web, id); kind = 'kind'; cap = 'teas'; }
  else if (node.kind === 'grade') { teas = outE('found').map(tie => tie.b).filter(isTea); kind = 'found'; cap = 'teas that carry it'; }
  else if (node.kind === 'note') { teas = inE('tastes').map(tie => tie.a); kind = 'tastes'; cap = 'tasted in'; }
  teas.sort(sort);
  const cut = opts.maxTeas ?? 8;
  if (teas.length > cut + 1 && !opts.allTeas) groups.push({ cap, kind, ids: teas.slice(0, cut), more: teas.length - cut });
  else push(cap, kind, teas);
  return groups;
}

export interface CloseOptions {
  width: number;
  onTap?: (id: string) => void;
  onMore?: () => void;
  allTeas?: boolean;
  maxTeas?: number;
  minH?: number;
  /** The colour the double line's inner stroke takes, so it reads on the box behind it. */
  ground?: string;
}

/** Draws one thing and its close ties. Returns how many ties it drew. */
export function drawClose(svg: SVGSVGElement, web: Web, id: string, opts: CloseOptions): number {
  clear(svg);
  const node = web.N.get(id);
  if (!node) return 0;
  const W = opts.width;
  const wide = W >= 640;
  const FS = wide ? 15 : 13.5;
  const LH = FS + 3;
  const dx = wide ? Math.min(W * 0.2, 200) : 40;
  const labW = W / 2 - dx - 14;
  const groups = groupsFor(web, id, { allTeas: opts.allTeas, maxTeas: opts.maxTeas });
  const sides: Group[][] = [[], []];
  const count = [0, 0];
  for (const group of groups) {
    const side = count[0] <= count[1] ? 0 : 1;
    sides[side].push(group);
    count[side] += group.ids.length + (group.more ? 1 : 0) + 1.2;
  }
  interface Row { cap?: string; lane?: number; id?: string; kind?: TieKind; lines?: string[]; more?: number; y: number; h?: number }
  const built = sides.map(side => {
    let y = 0;
    const rows: Row[] = [];
    side.forEach((group, index) => {
      const lane = 6 + (side.length - 1 - index) * 6;
      rows.push({ cap: group.cap, y: y + 10 });
      y += 20;
      for (const other of group.ids) {
        const lines = wrap(wide ? web.N.get(other)!.label : web.N.get(other)!.short, FS, labW, 2);
        const h = lines.length * LH + 9;
        rows.push({ lane, id: other, kind: group.kind, lines, y: y + h / 2, h });
        y += h;
      }
      if (group.more) { rows.push({ lane, more: group.more, kind: group.kind, y: y + 15, h: 30 }); y += 30; }
      y += 12;
    });
    return { rows, h: Math.max(0, y - 12) };
  });
  const centre = wrap(node.label, FS + 2, wide ? 190 : Math.min(W - 60, 230), 2);
  const pw = Math.max(...centre.map(line => tw(line, FS + 2))) + 28;
  const ph = centre.length * (LH + 3) + 18;
  const stemTop = 22 + ph + 16;
  const H = wide ? Math.max(built[0].h, built[1].h, ph + 40, opts.minH ?? 0) + 24 : stemTop + Math.max(built[0].h, built[1].h) + 10;
  const cx = W / 2;
  const cy = wide ? H / 2 : 22 + ph / 2;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('height', String(H));
  if (opts.ground) svg.style.setProperty('--web-ground', opts.ground);
  const gT = el('g', {}, svg);
  const gN = el('g', {}, svg);
  let ties = 0;
  built.forEach((side, s) => {
    const sign = s === 0 ? -1 : 1;
    const y0 = wide ? cy - side.h / 2 : stemTop;
    for (const row of side.rows) {
      const y = y0 + row.y;
      const t = Math.max(-1, Math.min(1, (y - cy) / (H / 2)));
      const x = wide ? cx + sign * dx * Math.sqrt(1 - (t * 0.72) * (t * 0.72)) : cx + sign * dx;
      const tx = x + sign * 11;
      const anchor = s === 0 ? 'end' : 'start';
      if (row.cap) { el('text', { x: tx, y: y + 4, class: 'cap-t', 'text-anchor': anchor }, gN, fitCap(row.cap, labW)); continue; }
      if (wide) tiePath(gT, `M${cx + sign * pw / 2} ${cy}C${cx + sign * (pw / 2 + (x - cx) * sign * 0.35)} ${cy} ${x - sign * 46} ${y} ${x} ${y}`, row.kind!);
      else { const lx = cx + sign * row.lane!; tiePath(gT, `M${lx} ${cy + ph / 2}V${y - 10}Q${lx} ${y} ${lx + sign * 10} ${y}H${x}`, row.kind!); }
      const g = el('g', { class: 'node' }, gN);
      const hitBox = { class: 'hit', x: s === 0 ? 0 : x - 8, y: y - row.h! / 2, width: s === 0 ? x + 8 : W - x + 8, height: row.h! };
      const press = (hit: SVGRectElement, act: () => void) => {
        hit.addEventListener('click', act);
        hit.addEventListener('keydown', event => { if (event.key === 'Enter') act(); });
      };
      if (row.more) {
        el('text', { x: tx, y: y + FS * 0.34, 'font-size': FS, 'text-anchor': anchor, class: 'more-t' }, g, `and ${row.more} more`);
        el('circle', { cx: x, cy: y, r: 2.2, class: 'dot' }, g);
        press(el('rect', { ...hitBox, role: 'link', tabindex: 0, 'aria-label': `and ${row.more} more` }, g), () => opts.onMore?.());
        continue;
      }
      ties += 1;
      el('circle', { cx: x, cy: y, r: web.N.get(row.id!)!.kind === 'tea' ? 3 : 3.8, class: 'dot' }, g);
      let ty = y - (row.lines!.length * LH) / 2 + LH * 0.76;
      for (const line of row.lines!) { el('text', { x: tx, y: ty, 'font-size': FS, 'text-anchor': anchor }, g, line); ty += LH; }
      press(el('rect', { ...hitBox, role: 'link', tabindex: 0, 'aria-label': web.N.get(row.id!)!.label }, g), () => opts.onTap?.(row.id!));
    }
  });
  el('text', { x: cx, y: cy - ph / 2 - 9, class: 'cap-t', 'text-anchor': 'middle' }, gN, KIND_WORD[node.kind]);
  el('rect', { x: cx - pw / 2, y: cy - ph / 2, width: pw, height: ph, rx: 8, class: 'pill' }, gN);
  let ty = cy - (centre.length * (LH + 3)) / 2 + (LH + 3) * 0.74;
  for (const line of centre) { el('text', { x: cx, y: ty, 'font-size': FS + 2, 'text-anchor': 'middle' }, gN, line); ty += LH + 3; }
  return ties;
}

// ─── The whole web ──────────────────────────────────────────────────────────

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

/** Draws every tie, the walked trail in gold. Tapping near a dot opens it. */
export function drawWhole(svg: SVGSVGElement, web: Web, trail: string[], width: number, onTap: (id: string) => void) {
  clear(svg);
  const L = layoutWeb(web);
  const W = width;
  const wide = W >= 640;
  const H = wide ? 640 : Math.round(W * 1.5);
  const px = wide ? 90 : 44;
  const py = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('height', String(H));
  const X = (i: number) => px + (wide ? L.u[i] : L.v[i]) * (W - 2 * px);
  const Y = (i: number) => py + (wide ? L.v[i] : L.u[i]) * (H - 2 * py);
  const walked = trail.filter(id => L.ix.has(id));
  const current = walked[walked.length - 1];
  const onTrail = new Set(walked);
  const gE = el('g', {}, svg);
  const gN = el('g', {}, svg);
  const gL = el('g', {}, svg);
  const tip = el('text', { 'font-size': 13.5, 'text-anchor': 'middle', class: 'tip-t' }, svg, '');
  const showTip = (i: number) => {
    const text = web.N.get(L.ids[i])!.label;
    const half = tw(text, 13.5) / 2;
    tip.textContent = text;
    tip.setAttribute('x', String(Math.max(half + 2, Math.min(W - half - 2, X(i)))));
    tip.setAttribute('y', String(Y(i) - 11));
  };
  for (const [a, b] of L.ed) el('path', { class: 'we', d: `M${X(a)} ${Y(a)}L${X(b)} ${Y(b)}` }, gE);
  for (let i = 1; i < walked.length; i += 1) {
    const a = L.ix.get(walked[i - 1])!; const b = L.ix.get(walked[i])!;
    el('path', { class: 'we on', d: `M${X(a)} ${Y(a)}L${X(b)} ${Y(b)}` }, gE);
  }
  const kindOf = (i: number) => web.N.get(L.ids[i])!.kind;
  const placed: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
  const dots = L.ids.map((_, i) => ({ x0: X(i) - 4, x1: X(i) + 4, y0: Y(i) - 4, y1: Y(i) + 4, i }));
  const label = (i: number, strong: boolean) => {
    const node = web.N.get(L.ids[i])!;
    const fs = strong ? 14 : wide ? 12.5 : 11.5;
    const w = tw(node.short, fs);
    const mk = (anchor: 'start' | 'end') => { const lx = anchor === 'start' ? X(i) + 8 : X(i) - 8; return { lx, anchor, x0: anchor === 'start' ? lx : lx - w, x1: anchor === 'start' ? lx + w : lx, y0: Y(i) - fs * 0.7, y1: Y(i) + fs * 0.5 }; };
    const hits = (box: { x0: number; x1: number; y0: number; y1: number }) => box.x0 < 2 || box.x1 > W - 2
      || placed.some(other => !(box.x1 < other.x0 - 4 || box.x0 > other.x1 + 4 || box.y1 < other.y0 - 2 || box.y0 > other.y1 + 2))
      || dots.some(other => other.i !== i && !(box.x1 < other.x0 || box.x0 > other.x1 || box.y1 < other.y0 || box.y0 > other.y1));
    let box = mk('start');
    if (hits(box)) { const alt = mk('end'); if (!hits(alt)) box = alt; else if (!strong) return; else if (box.x1 > W - 2) box = alt; }
    placed.push(box);
    el('text', { x: box.lx, y: Y(i) + fs * 0.34, 'font-size': fs, 'text-anchor': box.anchor, class: strong ? 'gold-t' : node.kind === 'family' ? '' : 'sub-t' }, gL, node.short);
  };
  L.ids.forEach((id, i) => {
    const node = web.N.get(id)!;
    const r = id === current ? 6 : node.kind === 'family' ? 5.5 : node.kind === 'type' ? 4.2 : node.kind === 'place' ? (node.parent ? 3.2 : 4.6) : node.kind === 'tea' ? 2.4 : node.kind === 'note' ? 2 : 2.8;
    const ring = node.kind === 'family' || node.kind === 'type';
    const dot = el('circle', { cx: X(i), cy: Y(i), r, class: `wn${ring ? ' ring' : ''}${onTrail.has(id) ? ' on' : ''}` }, gN);
    // The keyboard walks the pages and places; teas and notes are reached through their ties.
    if (node.kind === 'tea' || node.kind === 'note') return;
    dot.setAttribute('tabindex', '0');
    dot.setAttribute('role', 'link');
    dot.setAttribute('aria-label', node.label);
    dot.addEventListener('focus', () => showTip(i));
    dot.addEventListener('blur', () => { tip.textContent = ''; });
    dot.addEventListener('keydown', event => { if (event.key === 'Enter') onTap(id); });
  });
  walked.forEach(id => label(L.ix.get(id)!, true));
  const weight = (i: number) => {
    const node = web.N.get(L.ids[i])!;
    return (node.kind === 'family' ? 100 : node.kind === 'place' && !node.parent ? 80 : node.kind === 'type' ? 40 : node.kind === 'place' ? 30 : node.kind === 'tea' ? 0 : 10) + L.deg[i];
  };
  L.ids.map((_, i) => i).filter(i => !onTrail.has(L.ids[i])).sort((a, b) => weight(b) - weight(a))
    .forEach(i => { const kind = kindOf(i); if (kind === 'tea' || (kind === 'note' && !wide)) return; label(i, false); });
  const nearest = (event: MouseEvent) => {
    const rect = svg.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) * W) / rect.width; const my = ((event.clientY - rect.top) * H) / rect.height;
    let best = -1; let bd = 26 * 26;
    L.ids.forEach((_, i) => { const d = (X(i) - mx) ** 2 + (Y(i) - my) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  };
  svg.onmousemove = event => {
    const i = nearest(event);
    svg.style.cursor = i < 0 ? 'default' : 'pointer';
    if (i < 0) tip.textContent = '';
    else showTip(i);
  };
  svg.onmouseleave = () => { tip.textContent = ''; };
  svg.onclick = event => { const i = nearest(event); if (i >= 0) onTap(L.ids[i]); };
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
  if ((words = inc('sits')).length) parts.push(`holds ${listWords(words)}`);
  if ((words = inc('made')).length) parts.push(`is home to ${listWords(words)}`);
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
    band(rowsNote, xN, body * 0.2, body * 0.6, 'Notes from the cup', 44, xT - xN - 80);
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
    band(rowsNote, xR, tEnd + 26 + 90, pEnd - tEnd - 26 - 180, 'Notes from the cup', 52, W - xR);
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

