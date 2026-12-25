import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { mediaUrl } from '../../lib/mediaUrl';
import { smallShopPhoto, tinyPhoto } from '../../lib/smallShopPhoto';

/**
 * A photo shown small (a list's tea square, a seller's face on a supplier row)
 * loads as a true thumbnail: the first time, the photo is fetched once, shrunk
 * on the device to twice the size it shows at and kept in the browser's cache;
 * every visit after that reads the small copy only, so long lists don't lag
 * (Adrian, 2026-12-19: "make sure these thumbnails are only thumbnails").
 * A photo is never left out (Adrian, 2026-12-20: "several tea photos not
 * displaying"): only rows near the screen start, a few at a time, and anything
 * slow or failing (no Cache API, no OffscreenCanvas, data: or blob: photos, a
 * photo the device can't redraw, a broken small copy) shows the plain photo,
 * and a photo that no longer loads at all leaves the square empty.
 */
const CACHE = 'teajia-thumbs-v2';
const SLOW_MS = 2500;
const GIVE_UP_MS = 20000;
const AT_ONCE = 4;
const made = new Map<string, Promise<Blob | null>>();
let running = 0;
const waiting: Array<() => void> = [];

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>(go => waiting.push(go));
  else running += 1;
  // The finished turn is handed straight to the next in line, so the count never passes AT_ONCE.
  try { return await work(); } finally { const next = waiting.shift(); if (next) next(); else running -= 1; }
}

function keyOf(src: string, size: number) {
  return `${location.origin}/__thumb/${size}/${encodeURIComponent(src)}`;
}

async function shrink(src: string, size: number): Promise<Blob | null> {
  if (/^(data|blob):/i.test(src)) return null;
  if (typeof caches === 'undefined' || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') return null;
  const cache = await caches.open(CACHE);
  const hit = await cache.match(keyOf(src, size));
  if (hit) return hit.blob();
  return inTurn(async () => {
    const response = await fetch(src, { signal: AbortSignal.timeout(GIVE_UP_MS) });
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    if (!bitmap.width || !bitmap.height) { bitmap.close(); return null; }
    const scale = Math.min(1, size / Math.min(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) { bitmap.close(); return null; }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    // WebP keeps a cut-out photo's clear ground; a device that can't write it hands back PNG, which is still small at this size.
    const small = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
    if (!small.size) return null;
    await cache.put(keyOf(src, size), new Response(small, { headers: { 'Content-Type': small.type } })).catch(() => undefined);
    return small;
  });
}

function thumbFor(src: string, size: number) {
  const key = `${size}|${src}`;
  let pending = made.get(key);
  if (!pending) {
    pending = shrink(src, size).catch(() => null);
    made.set(key, pending);
    void pending.then(blob => { if (!blob) made.delete(key); });
  }
  return pending;
}

function forget(src: string, size: number) {
  made.delete(`${size}|${src}`);
  if (typeof caches !== 'undefined') void caches.open(CACHE).then(cache => cache.delete(keyOf(src, size))).catch(() => undefined);
}

/** `size` is the longest side it shows at, in CSS pixels; the copy kept is twice that. */
export function ThumbImage({ src, size, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { src: string; size: number }) {
  // A site photo with a small copy starts from it, never from the large one.
  const full = mediaUrl(size <= 80 ? tinyPhoto(src) : size <= 160 ? smallShopPhoto(src) : src);
  const [holder, setHolder] = useState<HTMLSpanElement | null>(null);
  const [nearFor, setNearFor] = useState<string | null>(null);
  const near = nearFor === full;
  const [shown, setShown] = useState<string | null>(null);
  const [plain, setPlain] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (near || !holder) return;
    if (typeof IntersectionObserver === 'undefined') { setNearFor(full); return; }
    const watch = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setNearFor(full); watch.disconnect(); }
    }, { rootMargin: '300px' });
    watch.observe(holder);
    return () => watch.disconnect();
  }, [full, near, holder]);

  useEffect(() => {
    setShown(null); setPlain(false); setGone(false);
    if (!near) return;
    let live = true;
    let url: string | null = null;
    const slow = window.setTimeout(() => { if (live) setPlain(true); }, SLOW_MS);
    void thumbFor(full, size * 2).then(blob => {
      if (!live) return;
      window.clearTimeout(slow);
      if (blob) { url = URL.createObjectURL(blob); setShown(url); } else setPlain(true);
    });
    return () => { live = false; window.clearTimeout(slow); if (url) URL.revokeObjectURL(url); };
  }, [full, size, near]);

  // A photo whose address no longer answers leaves its square empty, never a broken-picture mark.
  if (gone || (!shown && !plain)) return <span ref={setHolder} aria-hidden="true" className={props.className} />;
  return <img alt="" {...props} src={shown ?? full} loading="lazy" decoding="async"
    onError={event => {
      props.onError?.(event);
      // A broken small copy gives way to the photo itself, and is made again next time.
      if (shown) { forget(full, size * 2); setShown(null); setPlain(true); } else setGone(true);
    }} />;
}
