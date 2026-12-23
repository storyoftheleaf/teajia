/** The three ways the home page's day is drawn. `hour` runs 0 (dawn) to 4 (night). */
export const PHOTOS = [
  { src: '/photos/wisdom/wuyi-mountains.webp', at: '50% 50%' },
  { src: '/home/pour-hands.webp', at: '58% 45%' },
  { src: '/photos/tea-spaces/bonsai-heart-cover.webp', at: '62% 55%' },
  { src: '/photos/tea-spaces/hall-dusk.webp', at: '50% 62%' },
  { src: '/photos/tea-spaces/tatami-circle-cover.webp', at: '60% 60%' },
];
export type Scene = (hour: number, root: HTMLElement) => void;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** A value set at each hour, read anywhere between them. */
const between = (stops: number[], hour: number) => {
  const i = Math.min(stops.length - 2, Math.floor(hour));
  return mix(stops[i], stops[i + 1], hour - i);
};
const colour = (stops: number[][], hour: number) => `rgb(${[0, 1, 2].map(c => Math.round(between(stops.map(s => s[c]), hour))).join(' ')})`;

/* 1. The moon window: the day seen through one round window, each hour sliding over the last like an eclipse. */
const WALL = [[42, 36, 31], [45, 41, 36], [50, 45, 38], [44, 29, 22], [16, 14, 13]];
export const moonWindow: Scene = (hour, root) => {
  const { clientWidth: w, clientHeight: h } = root;
  const wide = w >= 1000;
  const r = wide ? Math.min(h * 0.41, w * 0.27) : Math.min(w * 0.43, h * 0.27);
  const cx = wide ? w * 0.66 : w * 0.5;
  const cy = wide ? h * 0.5 : h * 0.36;
  const full = Math.hypot(w, h);
  root.style.backgroundColor = colour(WALL, hour);
  root.querySelectorAll<HTMLElement>('.moon-photo').forEach((el, index) => {
    // The dawn fills the page and draws in to the window; the night fills it again.
    const arrive = index === 0 ? 1 : clamp(hour - index + 1);
    const radius = index === 0 ? mix(full, r, ease(hour / 0.62))
      : index === 4 ? mix(r, full, ease((arrive - 0.62) / 0.38)) : r;
    const slide = index === 4 ? ease(arrive / 0.62) : ease(index === 1 ? (arrive - 0.35) / 0.65 : arrive);
    const away = 1 - slide;
    const x = cx + away * r * 2.7 + (wide ? 0 : away * w * 0.2);
    const y = cy - Math.sin(away * Math.PI) * r * 0.22 + away * r * 0.3;
    el.style.visibility = index > 0 && slide <= 0 || hour - index >= 1 ? 'hidden' : 'visible';
    el.style.clipPath = `circle(${radius}px at ${x}px ${y}px)`;
    const img = el.firstElementChild as HTMLElement;
    if (index > 0 && index < 4) {
      Object.assign(img.style, { left: `${x - r}px`, top: `${y - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
      img.style.transform = `scale(${1.02 + 0.12 * away})`;
    }
  });
  const rim = root.querySelector<HTMLElement>('.moon-rim');
  if (!rim) return;
  Object.assign(rim.style, { left: `${cx - r}px`, top: `${cy - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
  rim.style.opacity = String(Math.min(ease((hour - 0.58) / 0.12), 1 - ease((hour - 3.58) / 0.06)));
  // The sun goes over the window's rim from left to right as the day passes.
  rim.style.setProperty('--sun-turn', `${-90 + (hour / 4) * 180}deg`);
};

/* 2. Window light: a paper window's light crosses a dark wall, and the day is seen only where it falls. */
const LIGHT = [[255, 190, 130], [255, 232, 190], [255, 250, 235], [255, 170, 90], [240, 150, 80]];
export function windowLight(canvas: HTMLCanvasElement, redraw: () => void): (hour: number, seconds: number) => void {
  const ctx = canvas.getContext('2d');
  const photos = PHOTOS.map(({ src }) => { const img = new Image(); img.onload = redraw; img.src = src; return img; });
  // One branch of bamboo, drawn once with soft edges: its shadow moves in the light.
  const branch = document.createElement('canvas');
  branch.width = 900; branch.height = 900;
  const b = branch.getContext('2d');
  if (b) {
    b.shadowColor = '#000'; b.shadowBlur = 16; b.shadowOffsetX = 2000;
    // A thin twig coming in from the corner, with its leaves hanging in small fans.
    const twig = (t: number) => [930 * (1 - t) ** 2 + 1200 * t * (1 - t) + 230 * t ** 2, 40 * (1 - t) ** 2 + 140 * t * (1 - t) + 330 * t ** 2];
    b.lineWidth = 5; b.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) { const [x, y] = twig(t); b.lineTo(x - 2000, y); }
    b.stroke();
    for (let node = 0; node < 6; node++) {
      const [x, y] = twig(0.12 + node * 0.176);
      const leaves = 3 + node % 2;
      for (let leaf = 0; leaf < leaves; leaf++) {
        const long = 190 + ((node * 37 + leaf * 61) % 110); const half = 19 + (node * 5 + leaf * 3) % 8;
        b.save(); b.translate(x - 2000, y); b.rotate(1.25 + (leaf - (leaves - 1) / 2) * 0.42 + Math.sin(node * 1.9) * 0.2);
        b.beginPath(); b.moveTo(0, 0);
        b.bezierCurveTo(long * 0.22, -half, long * 0.55, -half * 0.9, long, 6);
        b.bezierCurveTo(long * 0.55, half * 0.7, long * 0.22, half, 0, 0); b.fill();
        b.restore();
      }
    }
  }
  return (hour, seconds) => {
    if (!ctx) return;
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const wide = w >= 1000;
    const cols = wide ? 3 : 2; const rows = wide ? 2 : 3;
    const boxW = wide ? w * 0.48 : w * 0.8; const boxH = wide ? h * 0.72 : h * 0.5;
    const cx = (wide ? between([0.65, 0.66, 0.67, 0.7, 0.69], hour) : between([0.46, 0.49, 0.5, 0.52, 0.5], hour)) * w;
    const cy = (wide ? between([0.53, 0.49, 0.47, 0.5, 0.5], hour) : between([0.33, 0.32, 0.31, 0.32, 0.32], hour)) * h;
    const lean = between([-0.3, -0.16, 0, 0.18, 0.05], hour) * (wide ? 1 : 0.5);
    const flicker = hour > 3 ? 1 - (hour - 3) * 0.05 * (1 + Math.sin(seconds * 7) * Math.sin(seconds * 3.1)) : 1;
    const gap = wide ? 13 : 9;
    const paneW = (boxW - gap * (cols - 1)) / cols; const paneH = (boxH - gap * (rows - 1)) / rows;
    const tint = colour(LIGHT, hour);
    const now = Math.min(4, Math.floor(hour)); const turning = hour - now;
    const path = (col: number, row: number) => {
      const left = cx - boxW / 2 + col * (paneW + gap); const top = cy - boxH / 2 + row * (paneH + gap);
      const at = (y: number) => (cy - y) * lean;
      ctx.beginPath();
      ctx.moveTo(left + at(top), top); ctx.lineTo(left + paneW + at(top), top);
      ctx.lineTo(left + paneW + at(top + paneH), top + paneH); ctx.lineTo(left + at(top + paneH), top + paneH); ctx.closePath();
    };
    // The light spills a little past the window.
    ctx.save(); ctx.shadowColor = tint; ctx.shadowBlur = 90 * scale; ctx.globalAlpha = 0.34 * flicker; ctx.fillStyle = tint;
    for (let i = 0; i < cols * rows; i++) { path(i % cols, Math.floor(i / cols)); ctx.fill(); }
    ctx.restore();
    const reach = boxH * Math.abs(lean) + 40;
    const place = (index: number, alpha: number) => {
      const img = photos[index];
      if (!img?.naturalWidth || alpha <= 0) return;
      const bw = boxW + reach; const bh = boxH + 40;
      const cover = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
      const iw = img.naturalWidth * cover; const ih = img.naturalHeight * cover;
      const [px, py] = PHOTOS[index].at.split(' ').map(v => parseFloat(v) / 100);
      ctx.globalAlpha = alpha * flicker;
      ctx.drawImage(img, cx - bw / 2 + (bw - iw) * px, cy - bh / 2 + (bh - ih) * py, iw, ih);
    };
    for (let i = 0; i < cols * rows; i++) {
      const col = i % cols; const row = Math.floor(i / cols);
      ctx.save(); path(col, row); ctx.clip();
      ctx.fillStyle = '#14110e'; ctx.fillRect(0, 0, w, h);
      // The next hour comes in one pane at a time, from the side the light comes from.
      const turn = ease(turning * 2.1 - (col * rows + row) / (cols * rows) * 1.1);
      place(now, 1); place(now + 1, turn);
      ctx.globalAlpha = 0.1; ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = between([0.5, 0.42, 0.3, 0.45, 0.2], hour);
      const size = boxH * 1.15; const sway = Math.sin(seconds * 0.7) * 0.022 + Math.sin(seconds * 0.31) * 0.02;
      ctx.translate(cx + boxW * 0.56 - (hour / 4) * boxW * 0.35, cy - boxH * 0.62); ctx.rotate(sway);
      ctx.drawImage(branch, -size, 0, size, size);
      ctx.restore();
    }
  };
}

/* 3. The valley: Wuyi from first light to stars. The sun is a cup of tea; the moon is another. */
const TOP = [[52, 62, 74], [84, 110, 122], [88, 122, 134], [48, 36, 56], [7, 9, 15]];
const MIDDLE = [[128, 122, 114], [150, 160, 154], [146, 166, 164], [140, 70, 54], [13, 18, 31]];
const LOW = [[222, 158, 98], [222, 196, 148], [206, 204, 184], [226, 134, 62], [30, 36, 52]];
export const valley: Scene = (hour, root) => {
  const { clientWidth: w, clientHeight: h } = root;
  const wide = w >= 1000;
  const size = wide ? h * 0.36 : w * 0.5;
  const ridge = wide ? h * 0.54 : h * 0.42;
  root.style.background = `linear-gradient(${colour(TOP, hour)}, ${colour(MIDDLE, hour)} 32%, ${colour(LOW, hour)} ${wide ? 56 : 46}%)`;
  const find = (name: string) => root.querySelector<HTMLElement>(name);
  const land = find('.valley-land');
  if (land) land.style.filter = `brightness(${between([0.8, 1.05, 1.16, 0.62, 0.2], hour)}) saturate(${between([1, 0.95, 0.85, 1.3, 0.35], hour)})`;
  const stars = find('.valley-stars');
  if (stars) stars.style.opacity = String(ease(hour - 3));
  const put = (el: HTMLElement | null, x: number, y: number) => {
    if (!el) return;
    el.style.inlineSize = `${size}px`;
    el.style.transform = `translate3d(${x * w - size / 2}px, ${y - size / 2}px, 0)`;
  };
  // It comes up from behind the mountains at dawn and goes down behind them at dusk.
  const sunX = wide ? between([0.46, 0.55, 0.66, 0.8, 0.9], hour) : between([0.42, 0.5, 0.56, 0.68, 0.8], hour);
  const sun = find('.valley-sun');
  put(sun, sunX, between([ridge + size * 0.02, h * (wide ? 0.33 : 0.27), h * (wide ? 0.24 : 0.19), ridge - size * 0.08, ridge + size * 1.2], hour));
  sun?.style.setProperty('--deep', String(ease(hour - 2)));
  sun?.style.setProperty('--clear', String(1 - ease((hour - 2.8) / 0.2)));
  sun?.style.setProperty('--glow', String(between([0.75, 0.5, 0.4, 0.8, 0], hour)));
  put(find('.valley-moon'), wide ? 0.66 : 0.6, mix(ridge + size * 1.1, h * (wide ? 0.27 : 0.22), ease((hour - 3.15) / 0.85)));
};
