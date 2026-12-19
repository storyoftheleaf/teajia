import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { mediaUrl } from '../../lib/mediaUrl';

/**
 * A photo shown small (a list's tea square, a seller's face on a supplier row)
 * loads as a true thumbnail: the first time, the photo is fetched once, shrunk
 * on the device to twice the size it shows at and kept in the browser's cache;
 * every visit after that reads the small copy only, so long lists don't lag
 * (Adrian, 2026-12-19: "make sure these thumbnails are only thumbnails").
 * Anything that fails (no Cache API, no OffscreenCanvas, data: or blob: photos) falls back to the plain photo.
 */
const CACHE = 'teajia-thumbs-v1';
const made = new Map<string, Promise<Blob | null>>();

async function shrink(src: string, size: number): Promise<Blob | null> {
  if (/^(data|blob):/i.test(src)) return null;
  if (typeof caches === 'undefined' || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') return null;
  const key = `${location.origin}/__thumb/${size}/${encodeURIComponent(src)}`;
  const cache = await caches.open(CACHE);
  const hit = await cache.match(key);
  if (hit) return hit.blob();
  const response = await fetch(src);
  if (!response.ok) return null;
  const bitmap = await createImageBitmap(await response.blob());
  const scale = Math.min(1, size / Math.min(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const small = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  await cache.put(key, new Response(small, { headers: { 'Content-Type': 'image/jpeg' } })).catch(() => undefined);
  return small;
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

/** `size` is the longest side it shows at, in CSS pixels; the copy kept is twice that. */
export function ThumbImage({ src, size, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { src: string; size: number }) {
  const full = mediaUrl(src);
  const [shown, setShown] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setShown(null); setFailed(false);
    let url: string | null = null;
    void thumbFor(full, size * 2).then(blob => {
      if (!live) return;
      if (blob) { url = URL.createObjectURL(blob); setShown(url); } else setFailed(true);
    });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [full, size]);
  if (!shown && !failed) return <span aria-hidden="true" className={props.className} />;
  return <img alt="" {...props} src={shown ?? full} loading="lazy" decoding="async" />;
}
