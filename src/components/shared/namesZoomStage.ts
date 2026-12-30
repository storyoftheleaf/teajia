/**
 * Draws the zooming names, frame by frame, onto rows React has already made. Kept out of React because
 * it writes styles sixty times a second. It holds the one number (how far in) and follows the hand:
 * scroll, pinch, click, a push or pull on a phone. Nothing snaps, and a scroll never does two jobs.
 */
import { type Aim, type Box, type Coast, INERTIA_MS, clamp, frameAt, pinchStep, rowHeights, smooth, stillCoasting, wheelStep } from './namesZoomMath';

interface Row { root: HTMLElement; head: HTMLElement; body: HTMLElement; lift: number; lit: number; height: number; top: number }

export interface StageHooks {
  /** The row pointed at or opened. Must have drawn its page by the time it returns. */
  onActive: (index: number | null) => void;
  /** All the way in, or all the way back on the page. */
  onSettled: (index: number | null) => void;
  kinOf: (index: number) => ReadonlySet<number>;
}

const HEAD_REST = 44, HEAD_DEEP = 84, TEASER_ROOM = 104, SMALL = '(max-width: 819px), (max-height: 31em)', FOLLOW = 22, HOVER = 11, DIVE_MS = 620;

export class NamesZoomStage {
  private rows: Row[] = [];
  private depth = 0; private seen = 0;
  private active: number | null = null;
  private aim: Aim | null = null;
  private aimedAt: [number, number] | null = null;
  private dive: { from: number; to: number; at: number } | null = null;
  private frame = 0; private last = 0; private outAt = -1e6; private settled: number | null = null;
  private touch: { y: number; depth: number; on: boolean; spread: number } | null = null;
  private pinch = 1;
  private coast: Coast | null = null;
  /** Opened from a link, so its row may be nowhere near the window. */
  private linked = false;
  private everywhere: AbortController | null = null;
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly off = new AbortController();

  constructor(private readonly hold: HTMLElement, private readonly stage: HTMLElement, private readonly count: number, private readonly hooks: StageHooks) {
    this.rows = [...stage.querySelectorAll<HTMLElement>('[data-zoom-row]')].map(root => ({
      root, head: root.querySelector<HTMLElement>('[data-zoom-head]')!, body: root.querySelector<HTMLElement>('[data-zoom-body]')!,
      lift: 0, lit: 0, height: 0, top: 0,
    }));
    const { signal } = this.off, live = { signal, passive: false }, on = <K extends keyof HTMLElementEventMap>(type: K, run: (event: HTMLElementEventMap[K]) => void) => stage.addEventListener(type, run, live);
    on('wheel', event => this.wheel(event));
    on('pointermove', event => { if (event.pointerType === 'mouse') this.point(event); });
    on('pointerleave', event => { if (event.pointerType === 'mouse' && !this.depth && !this.seen) this.pick(null); });
    on('touchstart', event => this.touchStart(event)); on('touchmove', event => this.touchMove(event)); on('touchend', () => this.touchEnd());
    // Safari on a Mac reports a trackpad pinch only this way.
    for (const type of ['gesturestart', 'gesturechange']) stage.addEventListener(type, event => {
      const { scale, clientX, clientY } = event as Event & { scale: number; clientX: number; clientY: number };
      if (navigator.maxTouchPoints > 1) return;
      event.preventDefault();
      if (type === 'gesturestart') { this.pinch = 1; return; }
      this.move(pinchStep(scale, this.pinch), clientX, clientY); this.pinch = scale;
    }, live);
    window.addEventListener('resize', () => { this.fit(); this.paint(); }, { signal });
    this.paint();
  }

  destroy() {
    cancelAnimationFrame(this.frame); this.off.abort(); this.leaveWindow(); this.everywhere?.abort();
    // The rows outlive this stage when the list changes, so the marks go with it.
    this.rows.forEach(row => { row.root.removeAttribute('data-kin'); row.root.removeAttribute('data-open'); });
  }

  get isIn() { return this.depth > 0 || this.seen > 0; }

  /** Open one name all the way, from wherever it is now. */
  open(index: number, clientY?: number, at_once = false) {
    const moved = index !== this.active;
    // A tie leaves with its page and a click on a row focuses nothing: hold the keys here so Escape works.
    if (document.activeElement !== this.rows[index].head) this.stage.focus({ preventScroll: true });
    if (moved) this.pick(index);
    if (!this.isIn || !this.aim) this.aimAt(index, clientY);
    if (at_once) this.linked = true;
    if (at_once || this.still) { this.depth = this.seen = 1; this.dive = null; } else if (this.seen < 1) this.dive = { from: this.seen, to: 1, at: performance.now() };
    this.run();
  }

  close(at_once = false) {
    if (!this.isIn) return;
    this.bringRow();
    // The X, a tie or a link is about to be hidden: hand the keys back to the name.
    if (this.active !== null && this.stage.contains(document.activeElement)) this.rows[this.active].head.focus({ preventScroll: true });
    if (at_once || this.still) { this.depth = this.seen = 0; this.dive = null; } else this.dive = { from: this.seen, to: 0, at: performance.now() };
    this.run();
  }

  /** Too small to show a page whole: it is one column that scrolls. A phone, held either way, or a small window. */
  private get phone() { return window.matchMedia(SMALL).matches; }
  private full(): Box { return { x: 0, y: 0, w: document.documentElement.clientWidth, h: window.innerHeight }; }
  private rest(): Box { const r = this.hold.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }

  private rowAt(clientX: number, clientY: number): number | null {
    const box = this.stage.getBoundingClientRect();
    if (clientX < box.left || clientX > box.right) return null;
    let y = clientY - box.top;
    if (y < 0) return null;
    for (let i = 0; i < this.count; i += 1) { y -= this.rows[i].height; if (y < 0) return i; }
    return null;
  }

  private aimAt(index: number, clientY?: number) {
    const box = this.stage.getBoundingClientRect(), row = this.rows[index], y = clientY ?? box.top + row.top + row.height / 2;
    this.aim = { y, part: clamp((y - box.top - row.top) / Math.max(1, row.height), 0, 1) };
  }

  /** From a link the page beneath was never scrolled to the list. Do it while it is still covered, so coming out lands on the name. */
  private bringRow() {
    if (!this.linked || this.active === null) return;
    this.linked = false;
    const { y, h } = this.rest(), row = y + h * (this.active + 0.5) / this.count, { h: tall } = this.full();
    if (row < tall * 0.2 || row > tall * 0.8) window.scrollBy({ top: row - tall / 2, behavior: 'instant' });
    this.aim = null; this.aimedAt = null;
  }

  private pick(index: number | null) {
    if (index === this.active) return;
    const before = this.rows.map(row => row.height);
    this.active = index;
    this.hooks.onActive(index);
    this.fit();
    const kin = index === null ? null : this.hooks.kinOf(index);
    this.rows.forEach((row, i) => { row.root.toggleAttribute('data-kin', !!kin?.has(i)); row.root.toggleAttribute('data-open', i === index); });
    this.layout();
    this.rows.forEach((row, i) => { row.lift = before[i] - row.height; });
    this.run();
  }

  /** The page is set once at its final size, as large as fits the window whole; zooming only uncovers it. */
  private fit() {
    if (this.active === null) return;
    const page = this.rows[this.active].body.firstElementChild as HTMLElement | null, { w, h } = this.full();
    if (!page) return;
    if (this.phone) { page.style.cssText = `width:${w - 32}px`; return; }
    const columns = page.lastElementChild as HTMLElement, first = page.firstElementChild as HTMLElement;
    for (const scale of [1, 0.94, 0.88, 0.82, 0.76, 0.7]) {
      page.style.cssText = `width:${(w - 48) / scale}px;height:${(h - HEAD_DEEP - 20) / scale}px;zoom:${scale}`;
      if (columns.scrollWidth <= columns.clientWidth + 4 && first.scrollHeight <= first.clientHeight + 2) break;
    }
  }

  private wheel(event: WheelEvent) {
    if (!this.isIn && !event.ctrlKey) {
      // The end of a flick that brought the reader out must not go on to scroll the page. A new push may.
      this.coast = stillCoasting(this.coast, event.deltaY, performance.now());
      if (this.coast) event.preventDefault(); else this.everywhere?.abort();
      return;
    }
    if (this.phone && this.seen >= 1 && !event.ctrlKey) return;
    event.preventDefault();
    this.move(wheelStep(event), event.clientX, event.clientY);
  }

  private move(step: number, clientX: number, clientY: number) {
    if (this.dive) { this.dive = null; this.depth = this.seen; }
    if (!this.isIn && step <= 0) return;
    if (step < 0) this.bringRow();
    const far = !this.aimedAt || Math.hypot(clientX - this.aimedAt[0], clientY - this.aimedAt[1]) > 36;
    if (far || !this.isIn) {
      this.aimedAt = [clientX, clientY];
      const under = this.rowAt(clientX, clientY);
      if (under !== null && under !== this.active && this.seen < 0.35 && step > 0) this.pick(under);
      if (this.active !== null) this.aimAt(this.active, clientY);
    }
    if (this.active === null) return;
    this.depth = clamp(this.depth + step, 0, 1);
    if (this.depth < 0.003) this.depth = 0;
    this.run();
  }

  private point(event: PointerEvent) {
    if (this.isIn || performance.now() - this.outAt < INERTIA_MS) return;
    if (this.aimedAt && Math.hypot(event.clientX - this.aimedAt[0], event.clientY - this.aimedAt[1]) < 14) return;
    this.aimedAt = null;
    this.pick(this.rowAt(event.clientX, event.clientY));
  }

  // A phone: a tap goes in, the page then scrolls to be read, and pulling down from its top comes out. Two fingers do both.
  private touchStart(event: TouchEvent) {
    const [a, b] = [event.touches[0], event.touches[1]];
    this.touch = { y: a.clientY, depth: this.seen, on: false, spread: b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0 };
  }
  private touchMove(event: TouchEvent) {
    const touch = this.touch, [a, b] = [event.touches[0], event.touches[1]];
    if (!touch) return;
    if (b && touch.spread) {
      event.preventDefault();
      const spread = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      this.move((spread - touch.spread) / 260, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      touch.spread = spread; touch.on = true; return;
    }
    if (!this.isIn || this.active === null || touch.spread) return;
    const pulled = a.clientY - touch.y;
    if (!touch.on) {
      if (Math.abs(pulled) < 8) return;
      if (touch.depth >= 1 && (pulled < 0 || this.rows[this.active].body.scrollTop > 0)) { this.touch = null; return; }
      this.dive = null; this.bringRow(); touch.on = true; touch.y = a.clientY;
    }
    if (event.cancelable) event.preventDefault();
    this.depth = clamp(touch.depth - (a.clientY - touch.y) / (window.innerHeight * 0.55), 0, 1);
    this.run();
  }
  private touchEnd() {
    if (this.touch?.on && this.depth > 0 && this.depth < 1) this.dive = { from: this.seen, to: this.depth > (this.touch.depth >= 1 ? 0.8 : 0.3) ? 1 : 0, at: performance.now() };
    this.touch = null; this.run();
  }

  private run() { if (!this.frame) { this.last = performance.now(); this.frame = requestAnimationFrame(now => this.tick(now)); } }

  private tick(now: number) {
    const dt = clamp((now - this.last) / 1000, 0, 0.05), follow = this.still ? 1 : 1 - Math.exp(-FOLLOW * dt), ease = this.still ? 1 : 1 - Math.exp(-HOVER * dt);
    this.last = now;
    let busy = false;
    if (this.dive) {
      const part = clamp((now - this.dive.at) / DIVE_MS, 0, 1);
      this.depth = this.seen = this.dive.from + (this.dive.to - this.dive.from) * smooth(part);
      if (part < 1) busy = true; else { this.depth = this.seen = this.dive.to; this.dive = null; }
    } else if (Math.abs(this.depth - this.seen) > 0.0008) { this.seen += (this.depth - this.seen) * follow; busy = true; } else this.seen = this.depth;
    this.rows.forEach((row, i) => {
      row.lift = Math.abs(row.lift) > 0.2 ? row.lift * (1 - ease) : 0;
      const lit = i === this.active ? 1 : 0;
      row.lit = Math.abs(lit - row.lit) > 0.006 ? row.lit + (lit - row.lit) * ease : lit;
      if (row.lift || row.lit !== lit) busy = true;
    });
    this.paint();
    this.frame = busy ? requestAnimationFrame(next => this.tick(next)) : 0;
    const settled = this.seen >= 1 ? this.active : this.seen === 0 ? null : this.settled;
    if (settled !== this.settled) { this.settled = settled; this.hooks.onSettled(settled); }
  }

  /** Over everything while it is open: the browser's top layer, so no parent can clip it. */
  private enterWindow() {
    if (this.stage.hasAttribute('data-in')) return;
    this.stage.setAttribute('data-in', '');
    // Coming out, the names shrink away from under the pointer; the scroll that moves them must still be heard.
    this.everywhere?.abort(); this.everywhere = new AbortController();
    // Back on the page, a ctrl wheel elsewhere is the browser's own zoom again, not ours.
    window.addEventListener('wheel', event => { if (!event.defaultPrevented && (this.isIn || !event.ctrlKey)) this.wheel(event); }, { signal: this.everywhere.signal, passive: false });
    if (typeof this.stage.showPopover === 'function') { this.stage.setAttribute('popover', 'manual'); this.stage.showPopover(); }
  }
  private leaveWindow() {
    if (!this.stage.hasAttribute('data-in')) return;
    if (this.stage.hasAttribute('popover')) { this.stage.hidePopover(); this.stage.removeAttribute('popover'); }
    this.stage.removeAttribute('data-in'); this.stage.style.cssText = '';
    this.rows.forEach(row => { row.body.scrollTop = 0; });
    this.outAt = performance.now(); this.aim = null; this.linked = false;
    this.coast = { since: this.outAt, first: 0, at: this.outAt, size: Infinity };
    if (this.phone) { this.active = null; this.rows.forEach(row => { row.root.removeAttribute('data-kin'); row.root.removeAttribute('data-open'); }); }
  }

  private layout(): Box {
    const rest = this.rest(), box = this.seen ? frameAt(rest, this.full(), this.seen) : rest;
    const heights = rowHeights({
      count: this.count, height: box.h, depth: this.seen, active: this.phone && !this.isIn ? null : this.active, open: this.phone ? 0 : HEAD_REST + TEASER_ROOM,
      kin: this.active === null ? undefined : this.hooks.kinOf(this.active), aim: this.aim && { ...this.aim, y: this.aim.y - box.y },
    });
    let top = 0;
    this.rows.forEach((row, i) => { row.height = heights[i] ?? 0; row.top = top; top += row.height; });
    return box;
  }

  private paint() {
    if (this.seen > 0) this.enterWindow(); else this.leaveWindow();
    const box = this.layout(), deep = smooth((this.seen - 0.3) / 0.7);
    if (this.seen > 0) this.stage.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;--zoom-deep:${deep.toFixed(3)}`;
    this.stage.toggleAttribute('data-deep', this.seen >= 1);
    let top = 0;
    this.rows.forEach((row, i) => {
      const height = Math.max(0, row.height + row.lift), style = row.root.style, own = deep * row.lit;
      row.height = height; row.top = top; top += height;
      style.cssText = `transform:translateY(${row.top.toFixed(2)}px);height:${height.toFixed(2)}px;visibility:${height < 1 ? 'hidden' : 'visible'};--zoom-lit:${row.lit.toFixed(3)};--zoom-hint:${(row.lit * clamp(1 - this.seen * 7, 0, 1)).toFixed(3)}`;
      const line = Math.min(height, HEAD_REST), headHeight = line + (HEAD_REST + (HEAD_DEEP - HEAD_REST) * own - line) * row.lit, small = clamp(height / 26, 0.3, 1);
      const size = small + ((this.phone ? 1 : 1.16) + 0.9 * own - small) * row.lit;
      row.head.style.cssText = `top:${(headHeight / 2).toFixed(2)}px;font-size:${size.toFixed(3)}em;opacity:${(clamp((height - 8) / 6, 0, 1) * (1 - row.lit) + row.lit).toFixed(3)}`;
      if (row.lit < 0.02) { row.body.style.visibility = 'hidden'; return; }
      const bodyTop = HEAD_REST + (HEAD_DEEP - HEAD_REST) * own, room = height - bodyTop;
      row.body.style.cssText = `visibility:visible;top:${bodyTop.toFixed(2)}px;opacity:${clamp(row.lit * 1.6 - 0.6, 0, 1).toFixed(3)};--zoom-edge:${this.seen >= 1 ? 0 : 1}`;
      if (i !== this.active) return;
      // Each part of the page appears once there is room for it, and goes the same way.
      const page = row.body.firstElementChild as HTMLElement | null;
      if (!page) return;
      const scale = Number(page.style.zoom) || 1, all = clamp((this.seen - 0.93) / 0.07, 0, 1), first = page.firstElementChild as HTMLElement;
      [...first.children].forEach((part, index) => {
        const element = part as HTMLElement, from = element.offsetTop * scale, need = Math.min(element.offsetHeight * scale, 120);
        element.style.opacity = index ? Math.max(all, clamp((room - 14 - from - need * 0.6) / (need * 0.4 + 14), 0, 1)).toFixed(3) : '1';
      });
      if (!this.phone) (page.lastElementChild as HTMLElement).style.opacity = Math.max(all, smooth((this.seen - 0.35) / 0.45)).toFixed(3);
    });
  }
}
