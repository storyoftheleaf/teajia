/**
 * A map you go into (`LandZoom`), frame by frame. One number says how far in the reader is: `across`,
 * how much land the window holds, from a continent to one mountain. Scroll, pinch and click only change
 * that number and the spot under it; the tilt, the names, the names beside the land and the story all
 * follow from it, so every place on the way in is the same place on the way out.
 *
 * The same manners as the zooming names (`NamesZoom`): at rest it sits in the page and a scroll moves
 * the page; a click or a pinch goes in, and it opens out to the whole window; from then on a scroll only
 * zooms, nothing snaps, and all the way out is the page again.
 */
import { type Coast, clamp, smooth, stillCoasting } from './namesZoomMath';
import { type Land, eastOf, fetchLand, heightOf, inside, mix, southOf } from './landData';
import { LandDrawing, type Layer } from './landDrawing';

export interface LandRegion { id: string; west: number; south: number; east: number; north: number }
export interface LandPlace { id: string; in: string; lat: number; lon: number }
interface Region { id: string; x: number; y: number; box: [number, number, number, number]; pin: HTMLElement }
interface Place { id: string; region: Region; x: number; y: number; pin: HTMLElement }
type Spot = Region | Place;
interface Camera { x: number; y: number; across: number }
interface Flight { from: Camera; to: Camera; at: number; ms: number; free?: boolean; then?: () => void }
/** Where a name last stood: to the left of its spot or the right, and how high above it. */
interface Stand { left: boolean; stem: number }

export interface LandHooks {
  /** The region and the place the reader is over, as it changes. */
  onWhere: (region: string | null, place: string | null) => void;
  /** Come to rest on one of them, or back on the page. */
  onSettled: (id: string | null) => void;
  /** Pointing at one, on the land or beside it. */
  onHot: (id: string | null) => void;
}

const SMALL = '(max-width: 819px), (max-height: 31em)', FOLLOW = 12, MIN_FLIGHT = 1150;
/** Land across, in the map's own thousandths of the globe: over this no region is meant, under this one place is. */
const REGION_FROM = 62, PLACE_FROM = 3.6, STORY_FROM = 3.4;
const isPlace = (spot: Spot | null): spot is Place => !!spot && 'region' in spot;

export class LandZoomStage {
  private readonly canvas = document.createElement('canvas');
  private readonly drawing: LandDrawing;
  private readonly regions: Region[]; private readonly places: Place[];
  private readonly lands = new Map<string, Land>(); private readonly asked = new Set<string>();
  private cam: Camera = { x: 0, y: 0, across: 1 };
  private want: Camera | null = null; private flight: Flight | null = null;
  private region: Region | null = null; private place: Place | null = null; private hot: Spot | null = null;
  private regionLayer: Layer | null = null; private placeLayer: Layer | null = null;
  private inWindow = false; private frame = 0; private last = 0; private floor = 0;
  private lamp: [number, number, number, number] | null = null; private dim = 0;
  private told: string | null | undefined; private settled: string | null = null;
  private stands = new Map<Spot, Stand | null>(); private sizes = new Map<Spot, [number, number]>();
  private view = { eye: [0, 0, 0], cos: 1, sin: 0, tanX: 1, tanY: 1, shiftX: 0, shiftY: 0, tall: 0, distance: 1, width: 0, height: 0 };
  private coast: Coast | null = null; private pinch = 1;
  private hands = new Map<number, [number, number]>(); private moved = 0; private spread = 0;
  private everywhere: AbortController | null = null;
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly off = new AbortController();
  private ground: [number, number, number] = [0, 0, 0];

  /** Throws when this browser cannot draw the land. */
  constructor(private readonly hold: HTMLElement, private readonly stage: HTMLElement, regions: readonly LandRegion[], places: readonly LandPlace[], private readonly urlOf: (id: string) => string, private readonly hooks: LandHooks) {
    this.canvas.className = 'land-zoom-land'; this.canvas.setAttribute('aria-hidden', 'true');
    this.drawing = new LandDrawing(this.canvas, !this.small);
    stage.prepend(this.canvas);
    const pin = (id: string) => stage.querySelector<HTMLElement>(`[data-land-pin="${CSS.escape(id)}"]`)!;
    this.regions = regions.map(({ id, west, south, east, north }) => {
      const box: Region['box'] = [eastOf(west), southOf(north), eastOf(east), southOf(south)];
      return { id, box, x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, pin: pin(id) };
    });
    this.places = places.map(({ id, in: of, lat, lon }) => ({ id, region: this.regions.find(region => region.id === of)!, x: eastOf(lon), y: southOf(lat), pin: pin(id) }));
    this.ground = getComputedStyle(stage).getPropertyValue('--tea-bg-rgb').trim().split(/\s+/).map(part => Number(part) / 255) as [number, number, number];
    this.cam = this.rest();
    this.listen();
    this.load('asia');
    void document.fonts?.ready.then(() => { this.sizes.clear(); this.run(); });
    this.run();
  }

  destroy() {
    cancelAnimationFrame(this.frame); this.off.abort(); this.leaveWindow();
    this.drawing.destroy(); this.canvas.remove();
  }

  get isIn() { return this.inWindow; }
  /** The place or region the reader is at, or on the way to. */
  get at(): string | null { return this.inWindow ? (this.place ?? this.region)?.id ?? null : null; }

  /** Go to a region or a place from wherever this is now; null comes all the way out. Answers where it is going: a region with one place in it opens that place. */
  open(id: string | null, atOnce = false): string | null {
    if (id === null) { this.out(atOnce); return null; }
    const place = this.places.find(one => one.id === id), region = place?.region ?? this.regions.find(one => one.id === id);
    if (!region) return null;
    const alone = place ? null : this.only(region);
    if (alone) return this.open(alone.id, atOnce);
    this.enterWindow();
    this.region = region; this.place = place ?? null;
    this.load(region.id); if (place) this.load(place.id);
    this.heat(null);
    this.fly(place ? { x: place.x, y: place.y, across: this.closest } : { x: region.x, y: region.y, across: this.framed(region) }, atOnce);
    if (!this.stage.contains(document.activeElement) || (document.activeElement as HTMLElement).hasAttribute('data-land-pin')) this.stage.focus({ preventScroll: true });
    return id;
  }

  /** One level back: from a place to its region, from a region to the page. Answers where it is going. */
  up(): string | null {
    if (!this.inWindow) return null;
    const { place } = this;
    if (place && this.cam.across < 4 && !this.only(place.region)) return this.open(place.region.id);
    return this.open(null);
  }

  /** The + and the −: in or out around the middle. */
  nudge(inwards: boolean) {
    const { width, height } = this.view, box = this.stage.getBoundingClientRect();
    this.step(inwards ? 0.5 : 2, box.left + width / 2, box.top + height / 2);
  }

  heat(id: string | null) {
    const spot = id === null ? null : this.places.find(one => one.id === id) ?? this.regions.find(one => one.id === id) ?? null;
    if (this.flight && spot) return;
    if (spot === this.hot) return;
    this.hot = spot;
    if (spot) this.load(spot.id);
    this.hooks.onHot(spot?.id ?? null);
    this.run();
  }

  // ─── Sizes ───────────────────────────────────────────────────────────────

  /** Without the scrollbar some laptops keep beside the page. */
  private get windowWidth() { return document.documentElement.clientWidth; }
  private get small() { return window.matchMedia(SMALL).matches; }
  private get closest() { return this.small ? 0.62 : 0.95; }
  private only(region: Region) { const mine = this.places.filter(place => place.region === region); return mine.length === 1 ? mine[0] : null; }

  /** The whole map as it lies in the page. In the window it is the same ground at the same size, with more of it round the edge. */
  private rest(): Camera {
    const { width, height } = this.hold.getBoundingClientRect(), shape = width / Math.max(1, height);
    const lying = this.small
      ? { x: eastOf(110.5), y: southOf(26), across: Math.max(116, 104 * shape) }
      : { x: eastOf(107), y: southOf(24.5), across: clamp(118 * shape, 150, 226) };
    return this.inWindow ? { ...lying, across: lying.across * this.windowWidth / Math.max(1, width) } : lying;
  }

  private framed({ box }: Region) {
    const w = box[2] - box[0], h = box[3] - box[1], shape = this.windowWidth / window.innerHeight;
    return this.small ? Math.max(w * 1.25, h * 1.575 * shape) : Math.max(w * 1.55, h * shape * 1.02);
  }

  /** 0 with the map at rest, 1 close to the ground. */
  private depth(rest: Camera) { return 1 - clamp((Math.log(this.cam.across) - Math.log(6)) / (Math.log(rest.across) - Math.log(6)), 0, 1); }
  /** How much the names inside a region have taken over from the regions' own: whole once it fills the window. */
  private namesOut() { const { region } = this, near = region ? Math.max(36, this.framed(region) * 1.02) : 0; return region ? smooth((near * 1.6 - this.cam.across) / (near * 0.6)) : 0; }
  /** How much of a place's story is out. */
  private storyOut() { return this.place ? smooth((Math.log(STORY_FROM) - Math.log(this.cam.across)) / (Math.log(STORY_FROM) - Math.log(this.closest * 1.12))) : 0; }

  // ─── The window ──────────────────────────────────────────────────────────

  private enterWindow() {
    if (this.inWindow) return;
    const { width } = this.hold.getBoundingClientRect();
    this.inWindow = true;
    this.cam = { ...this.cam, across: this.cam.across * this.windowWidth / Math.max(1, width) };
    this.stage.setAttribute('data-in', '');
    this.everywhere?.abort(); this.everywhere = new AbortController();
    window.addEventListener('wheel', event => { if (!event.defaultPrevented) this.wheel(event); }, { signal: this.everywhere.signal, passive: false });
    // The browser's top layer, so no parent can clip it.
    if (typeof this.stage.showPopover === 'function') { this.stage.setAttribute('popover', 'manual'); this.stage.showPopover(); }
    this.paint();
  }

  private leaveWindow() {
    if (!this.inWindow) return;
    this.inWindow = false;
    if (this.stage.hasAttribute('popover')) { this.stage.hidePopover(); this.stage.removeAttribute('popover'); }
    this.stage.removeAttribute('data-in'); this.stage.style.removeProperty('clip-path');
    this.everywhere?.abort(); this.everywhere = null;
    const now = performance.now();
    this.coast = { since: now, first: 0, at: now, size: Infinity };
    this.want = null; this.flight = null; this.region = null; this.place = null; this.hot = null;
    this.cam = this.rest();
  }

  private out(atOnce = false) {
    if (!this.inWindow) return;
    const landed = () => { this.leaveWindow(); this.run(); };
    this.fly(this.rest(), atOnce, landed);
    if (this.flight) this.flight.free = true;
  }

  // ─── Moving ──────────────────────────────────────────────────────────────

  private fly(to: Camera, atOnce = false, then?: () => void) {
    this.want = null;
    if (atOnce || this.still) { this.cam = { ...to }; this.flight = null; then?.(); this.run(); return; }
    const far = Math.abs(Math.log(this.cam.across / to.across));
    this.flight = { from: { ...this.cam }, to, at: performance.now(), ms: MIN_FLIGHT + 260 * Math.min(far, 4), then };
    this.run();
  }

  private flown(flight: Flight, now: number): boolean {
    const { from, to } = flight, part = clamp((now - flight.at) / flight.ms, 0, 1), s = smooth(part);
    // Between two far places it rises on the way, to show where it is going.
    const rise = Math.max(0, Math.log(Math.hypot(to.x - from.x, to.y - from.y) * 1.15 / Math.max(from.across, to.across)));
    const bend = 1 + 1.4 * Math.min(1, Math.abs(Math.log(from.across / to.across)) / 2);
    // Going in it moves over first and drops after; coming out, the other way round.
    const over = to.across < from.across ? 1 - (1 - s) ** bend : to.across > from.across ? s ** bend : s;
    this.cam = { x: mix(from.x, to.x, over), y: mix(from.y, to.y, over), across: Math.exp(mix(Math.log(from.across), Math.log(to.across), s) + rise * 4 * s * (1 - s)) };
    return part >= 1;
  }

  /** In or out by a share, keeping the ground under the pointer under the pointer. */
  private step(share: number, clientX: number, clientY: number) {
    if (!this.inWindow) { if (share >= 1) return; this.enterWindow(); }
    this.flight = null;
    const from = this.want ?? this.cam, rest = this.rest(), across = clamp(from.across * share, this.closest, rest.across);
    const [gx, gy] = this.groundAt(clientX, clientY), part = 1 - across / from.across;
    let x = from.x + (gx - from.x) * part, y = from.y + (gy - from.y) * part;
    // Close to the ground it leans to the nearest place, so a scroll always arrives somewhere.
    if (share < 1 && across < 9 && this.region) {
      const near = this.nearest(this.places.filter(place => place.region === this.region), place => Math.hypot(place.x - gx, place.y - gy))[0], lean = smooth((9 - across) / 8) * 0.45;
      if (near) { x = mix(x, near.x, lean); y = mix(y, near.y, lean); }
    }
    // And coming out, back to the middle of the map.
    if (share > 1) { const lean = smooth((across / rest.across - 0.35) / 0.65); x = mix(x, rest.x, lean); y = mix(y, rest.y, lean); }
    this.want = { x, y, across };
    this.run();
  }

  private nearest<T>(list: readonly T[], far: (one: T) => number): [T | null, number] {
    let best: [T | null, number] = [null, Infinity];
    for (const one of list) { const distance = far(one); if (distance < best[1]) best = [one, distance]; }
    return best;
  }

  /** Which region and place the reader is over now. On a flight they are known already. */
  private derive() {
    const { cam } = this;
    if (!this.flight || this.flight.free) {
      if (cam.across > REGION_FROM) this.region = null;
      else {
        const [near, far] = this.nearest(this.regions, one => Math.hypot((cam.x - one.x) / (one.box[2] - one.box[0]), (cam.y - one.y) / (one.box[3] - one.box[1])));
        if (!this.region) this.region = far < 1.1 ? near : null;
        else if (cam.across > 14 && far < 1.1) this.region = near;
      }
      if (cam.across > PLACE_FROM || !this.region) this.place = null;
      else {
        const [near, far] = this.nearest(this.places.filter(one => one.region === this.region), one => Math.hypot(cam.x - one.x, cam.y - one.y));
        if (!this.place || far < Math.hypot(cam.x - this.place.x, cam.y - this.place.y) * 0.55) this.place = far < 1.6 ? near : null;
      }
    }
    if (this.region) this.load(this.region.id);
    if (this.place) this.load(this.place.id);
    const where = `${this.region?.id ?? ''} ${this.place?.id ?? ''}`;
    if (where !== this.told) { this.told = where; this.hooks.onWhere(this.region?.id ?? null, this.place?.id ?? null); }
  }

  private load(id: string) {
    if (this.asked.has(id)) return;
    this.asked.add(id);
    fetchLand(this.urlOf(id), this.off.signal).then(land => { this.lands.set(id, land); this.run(); }, () => {
      // Asked again the next time it is needed; the wider land is there meanwhile.
      if (!this.off.signal.aborted) window.setTimeout(() => this.asked.delete(id), 4000);
    });
  }

  // ─── Frames ──────────────────────────────────────────────────────────────

  private run() { if (!this.frame && !this.off.signal.aborted) { this.last = performance.now(); this.frame = requestAnimationFrame(now => this.tick(now)); } }

  private tick(now: number) {
    this.frame = 0;
    const dt = clamp((now - this.last) / 1000, 0, 0.05), follow = (rate: number) => (this.still ? 1 : 1 - Math.exp(-rate * dt));
    this.last = now;
    let busy = false;
    const ease = (from: number, to: number, rate: number, near = 0.004) => { const next = from + (to - from) * follow(rate); if (Math.abs(next - to) <= near) return to; busy = true; return next; };
    if (this.flight) {
      const { flight } = this;
      if (this.flown(flight, now)) { this.flight = null; flight.then?.(); } else busy = true;
    } else if (this.want) {
      const { cam, want } = this, f = follow(FOLLOW);
      cam.x += (want.x - cam.x) * f; cam.y += (want.y - cam.y) * f; cam.across = Math.exp(mix(Math.log(cam.across), Math.log(want.across), f));
      if (Math.abs(Math.log(cam.across / want.across)) > 0.002 || Math.hypot(cam.x - want.x, cam.y - want.y) > cam.across * 0.001) busy = true;
      else { this.cam = want; this.want = null; if (want.across > this.rest().across * 0.985) this.leaveWindow(); }
    }
    this.derive();
    // A finer patch melts in once it has come, and the one before it melts away first.
    const layer = (shown: Layer | null, land: Land | undefined): Layer | null => {
      if (shown && shown.land !== land) { const left = ease(shown.shown, 0, 14, 0.02); if (left > 0) return { land: shown.land, shown: left }; shown = null; }
      return land ? { land, shown: ease(shown?.shown ?? 0, 1, 5) } : null;
    };
    this.regionLayer = layer(this.regionLayer, this.region ? this.lands.get(this.region.id) : undefined);
    this.placeLayer = layer(this.placeLayer, this.place ? this.lands.get(this.place.id) : undefined);
    if ((this.regionLayer && this.regionLayer.shown < 1) || (this.placeLayer && this.placeLayer.shown < 1)) busy = true;
    const story = this.storyOut(), lit = this.region ?? (this.hot && !isPlace(this.hot) ? this.hot : null);
    this.dim = ease(this.dim, this.region ? (this.place ? 0.75 : 1) : lit ? 0.7 : 0, 6);
    if (lit) {
      const { box } = lit, to: [number, number, number, number] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, (box[2] - box[0]) * 0.68, (box[3] - box[1]) * 0.66];
      if (this.place) { to[0] = mix(to[0], this.place.x, story); to[1] = mix(to[1], this.place.y, story); }
      const { lamp } = this;
      this.lamp = lamp && this.dim > 0.05 ? to.map((value, i) => ease(lamp[i], value, 8)) as typeof to : to;
    }
    if (this.paint()) busy = true;
    if (busy) this.run(); else this.settle();
  }

  private settle() {
    const now = !this.inWindow ? null : this.place && this.storyOut() > 0.5 ? this.place.id : this.place ? this.settled : this.region?.id ?? this.settled;
    if (now === this.settled) return;
    this.settled = now;
    this.hooks.onSettled(now);
  }

  /** Draws this moment. True while the ground is still rising to its height. */
  private paint(): boolean {
    const asia = this.lands.get('asia'), { cam, stage } = this, small = this.small, rest = this.rest(), depth = this.depth(rest), story = this.storyOut();
    const width = stage.clientWidth, height = stage.clientHeight, shape = width / Math.max(1, height), tanY = small ? 0.34 : 0.24, tanX = tanY * shape;
    const tilt = mix(0.2, small ? 1.1 : 1.24, depth ** 0.8), tall = 2.1 * (cam.across / 1.1) ** 0.44 / 40.075 / 0.88;
    const place = this.placeLayer, region = this.regionLayer;
    let low = 0, busy = false;
    if (asia) {
      low = heightOf(place && place.shown > 0.5 ? place.land : region && region.shown > 0.5 ? region.land : asia, cam.x, cam.y);
      const goal = low * tall * depth, next = this.floor + (goal - this.floor) * (this.still ? 1 : 0.16);
      busy = Math.abs(goal - next) > cam.across * 0.002; this.floor = busy ? next : goal;
    }
    const distance = cam.across / 2 / tanX, cos = Math.cos(tilt), sin = Math.sin(tilt), target: [number, number, number] = [cam.x, -cam.y, this.floor];
    const eye: [number, number, number] = [target[0], target[1] - distance * sin, target[2] + distance * cos];
    // How far it has opened out of the page: the window shows the map's own place first, then all of it.
    const opened = this.inWindow ? smooth(Math.log(rest.across / cam.across) / Math.log(1.7)) : 0, box = this.hold.getBoundingClientRect();
    const beside = small ? 1 - story : this.region ? smooth((60 - cam.across) / 25) * (1 - story) : 0;
    let shiftX = small ? 0 : -0.54 * story - 0.17 * beside, shiftY = small ? 0.12 * depth + 0.42 * story + 0.22 * beside * (this.inWindow ? 1 : 0) : -0.06 * depth - 0.14 * story;
    if (this.inWindow) {
      shiftX = mix((box.left + box.width / 2) / width * 2 - 1, shiftX, opened); shiftY = mix(1 - (box.top + box.height / 2) / height * 2, shiftY, opened);
      const cut = (edge: number) => `${Math.max(0, edge * (1 - opened)).toFixed(1)}px`;
      stage.style.clipPath = opened >= 1 ? '' : `inset(${cut(box.top)} ${cut(width - box.right)} ${cut(height - box.bottom)} ${cut(box.left)})`;
    }
    this.view = { eye, cos, sin, tanX, tanY, shiftX, shiftY, tall, distance, width, height };
    stage.style.setProperty('--land-story', story.toFixed(3)); stage.style.setProperty('--land-opened', opened.toFixed(3));
    stage.toggleAttribute('data-story', story > 0.02); stage.toggleAttribute('data-read', story > 0.8);
    stage.toggleAttribute('data-beside', this.inWindow && story < 0.25 && this.namesOut() > 0.1);
    if (asia) {
      this.drawing.draw(asia, region, place, {
        target, eye, cos, sin, tanX, tanY, shiftX, shiftY, tall, across: cam.across, soft: cam.across * mix(0.0016, 0.0011, depth), distance, floor: low,
        lamp: this.lamp ?? [0, 0, 1, 1], dim: this.lamp ? this.dim : 0, ground: this.ground,
      }, width, height);
      this.label(story);
    }
    return busy;
  }

  // ─── Names on the land ───────────────────────────────────────────────────

  private heightAt(x: number, y: number) {
    const asia = this.lands.get('asia');
    let height = asia ? heightOf(asia, x, y) : 0;
    for (const layer of [this.regionLayer, this.placeLayer]) if (layer?.shown) height = mix(height, heightOf(layer.land, x, y), inside(layer.land, x, y) * layer.shown);
    return height;
  }

  /** Where a spot on the land stands on the screen, and how far away it is. */
  private screenOf(x: number, y: number): [number, number, number] {
    const { eye, cos, sin, tanX, tanY, shiftX, shiftY, tall, width, height } = this.view;
    const east = x - eye[0], north = -y - eye[1], up = this.heightAt(x, y) * tall - eye[2], away = north * sin - up * cos, rise = north * cos + up * sin;
    return [((east / (away * tanX) + shiftX + 1) / 2) * width, ((1 - (rise / (away * tanY) + shiftY)) / 2) * height, away];
  }

  private groundAt(clientX: number, clientY: number): [number, number] {
    const { eye, cos, sin, tanX, tanY, shiftX, shiftY, width, height } = this.view, box = this.stage.getBoundingClientRect();
    const nx = (clientX - box.left) / width * 2 - 1 - shiftX, ny = 1 - (clientY - box.top) / height * 2 - shiftY;
    const far = (this.floor - eye[2]) / Math.min(ny * tanY * sin - cos, -0.09);
    return [eye[0] + nx * tanX * far, -(eye[1] + (ny * tanY * cos + sin) * far)];
  }

  /** Each name takes the first free stand near its spot; one without room is a dot until it is pointed at. */
  private label(story: number) {
    const { width, height, distance } = this.view, { cam, region, small } = this;
    if (!width) return;
    const names = this.namesOut(), whole = 1 - names, own = this.stage.getBoundingClientRect(), taken: number[][] = [];
    const head = this.stage.querySelector('[data-land-head]')?.getBoundingClientRect();
    if (head) taken.push([head.left - own.left - 8, head.top - own.top - 8, head.right - own.left + 8, head.bottom - own.top + 6]);
    const right = small ? width - 6 : width - (region && names > 0.4 ? Math.min(330, width * 0.28) * (1 - story) : 0) - width * 0.54 * story;
    const foot = small && this.inWindow ? height * (story > 0.3 ? 0.42 : 0.56) : height - (small ? 8 : 24);
    const order = (spot: Spot) => (spot === this.hot ? -3 : spot === this.place ? -4 : isPlace(spot) ? 0 : -1);
    for (const spot of [...this.regions, ...this.places].sort((a, b) => order(a) - order(b))) {
      const place = isPlace(spot), { pin } = spot;
      let shown = place ? (region && spot.region === region ? names * (spot === this.place ? 1 : 1 - 0.55 * story) : 0) : whole;
      const [x, y, away] = shown < 0.05 ? [0, 0, 0] : this.screenOf(spot.x, spot.y);
      if (shown >= 0.05) shown *= 1 - smooth((away / distance - 1.7) / 0.4);
      if (shown < 0.05 || x < 4 || x > right || y < 10 || y > foot) { pin.hidden = true; continue; }
      pin.hidden = false;
      const [w, h] = this.sizeOf(spot), stem = spot === this.place && story > 0.4 ? 58 : place ? 24 : small ? 26 : 40;
      const boxOf = ({ left, stem: tall }: Stand) => [left ? x - w - 4 : x - 4, y - tall - h - 2, left ? x + 4 : x + w + 4, y - tall + 10];
      const free = (stand: Stand) => { const box = boxOf(stand); return box[0] >= 2 && box[1] >= 4 && box[2] <= right + (small ? 0 : 20) && !taken.some(other => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]); };
      const before = this.stands.get(spot);
      let stand = before && free(before) ? before : null;
      for (const tall of place ? [stem] : [stem, stem * 0.5, stem * 1.8, stem * 2.6]) for (const left of [false, true]) if (!stand && free({ left, stem: tall })) stand = { left, stem: tall };
      this.stands.set(spot, stand);
      const dot = !stand && spot !== this.hot && spot !== this.place, use = stand ?? { left: false, stem };
      pin.style.cssText = `transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px);opacity:${shown.toFixed(3)};--stem:${dot ? 0 : use.stem}px`;
      pin.toggleAttribute('data-left', use.left); pin.toggleAttribute('data-dot', dot); pin.toggleAttribute('data-hot', spot === this.hot); pin.toggleAttribute('data-here', spot === this.place && story > 0.4);
      if (!dot) taken.push(boxOf(use));
      taken.push([x - 5, y - 5, x + 5, y + 5]);
    }
  }

  private sizeOf(spot: Spot): [number, number] {
    const kept = this.sizes.get(spot);
    if (kept) return kept;
    const name = spot.pin.firstElementChild as HTMLElement, size: [number, number] = [name.offsetWidth + 8, name.offsetHeight - 6];
    if (name.offsetWidth) this.sizes.set(spot, size);
    return size;
  }

  // ─── Hands ───────────────────────────────────────────────────────────────

  private listen() {
    const { signal } = this.off, { stage, canvas } = this, live = { signal, passive: false };
    stage.addEventListener('wheel', event => this.wheel(event), live);
    // Safari on a Mac reports a trackpad pinch only this way.
    for (const type of ['gesturestart', 'gesturechange']) stage.addEventListener(type, event => {
      const { scale, clientX, clientY } = event as Event & { scale: number; clientX: number; clientY: number };
      if (navigator.maxTouchPoints > 1) return;
      event.preventDefault();
      if (type === 'gesturestart') { this.pinch = 1; return; }
      this.step(this.pinch / scale, clientX, clientY); this.pinch = scale;
    }, live);
    canvas.addEventListener('pointerdown', event => {
      this.hands.set(event.pointerId, [event.clientX, event.clientY]); this.moved = 0;
      if (this.hands.size === 2) this.spread = this.reach();
      if (event.pointerType === 'mouse' || this.inWindow) canvas.setPointerCapture(event.pointerId);
    }, { signal });
    canvas.addEventListener('pointermove', event => this.drag(event), { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, event => {
      const alone = this.hands.size === 1;
      this.hands.delete(event.pointerId); stage.removeAttribute('data-drag');
      if (type === 'pointerup' && alone && this.moved < 7) this.tap(event);
    }, { signal });
    canvas.addEventListener('webglcontextlost', event => event.preventDefault(), { signal });
    canvas.addEventListener('webglcontextrestored', () => { this.drawing.prepare(); this.run(); }, { signal });
    const resized = new ResizeObserver(() => { if (!this.inWindow && !this.want) this.cam = this.rest(); this.sizes.clear(); this.run(); });
    resized.observe(stage);
    signal.addEventListener('abort', () => resized.disconnect());
  }

  private reach() { const [a, b] = [...this.hands.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  private wheel(event: WheelEvent) {
    if (!this.inWindow && !event.ctrlKey) {
      // The end of a flick that brought the reader out must not go on to scroll the page. A new push may.
      this.coast = stillCoasting(this.coast, event.deltaY, performance.now());
      if (this.coast) event.preventDefault();
      return;
    }
    // Words longer than their room are read by scrolling, on a phone and where a story could not be fitted whole.
    const words = (event.target as Element).closest?.('[data-land-scrolls]');
    if (words && !event.ctrlKey && words.scrollHeight > words.clientHeight + 2) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 300 : 1);
    this.step(Math.exp(clamp(pixels, -120, 120) * (event.ctrlKey ? 0.012 : 0.0034)), event.clientX, event.clientY);
  }

  private drag(event: PointerEvent) {
    const hand = this.hands.get(event.pointerId);
    if (!hand) return;
    const dx = event.clientX - hand[0], dy = event.clientY - hand[1];
    this.moved += Math.abs(dx) + Math.abs(dy);
    this.hands.set(event.pointerId, [event.clientX, event.clientY]);
    if (this.hands.size === 2) {
      const [a, b] = [...this.hands.values()], now = this.reach();
      this.step(this.spread / Math.max(1, now), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); this.spread = now;
      return;
    }
    if (this.moved <= 6 || !this.inWindow) return;
    this.stage.setAttribute('data-drag', '');
    this.flight = null; this.want = null;
    const share = this.cam.across / this.view.width;
    this.cam = { ...this.cam, x: this.cam.x - dx * share, y: this.cam.y - dy * share / Math.max(0.45, this.view.cos) };
    this.run();
  }

  private tap(event: PointerEvent) {
    const [x, y] = this.groundAt(event.clientX, event.clientY), { region } = this;
    if (!region || this.cam.across > REGION_FROM) {
      const [near, far] = this.nearest(this.regions, one => Math.hypot((x - one.x) / (one.box[2] - one.box[0]), (y - one.y) / (one.box[3] - one.box[1])));
      if (near && far < 0.75) this.open(near.id);
    } else if (!this.place) {
      const [near, far] = this.nearest(this.places.filter(one => one.region === region), one => Math.hypot(one.x - x, one.y - y));
      if (near && far < this.cam.across * 0.08) this.open(near.id);
    }
  }
}

