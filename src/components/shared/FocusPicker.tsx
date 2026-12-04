import React, { useCallback, useEffect, useRef, useState } from 'react';
import { mediaUrl } from '../../lib/mediaUrl';

/** A focal point as the page applies it: CSS object-position, two percentages. */
export type Focus = { x: number; y: number };

export function focusToCss(focus: Focus): string {
  return `${Math.round(focus.x * 10) / 10}% ${Math.round(focus.y * 10) / 10}%`;
}

export function cssToFocus(value: string | null | undefined): Focus {
  const match = (value ?? '').match(/^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/);
  if (!match) return { x: 50, y: 50 };
  return { x: Math.min(100, Number(match[1])), y: Math.min(100, Number(match[2])) };
}

/**
 * The whole photo, uncropped, with a ring on the point that must stay in
 * frame. Tap or click anywhere to move it; drag the ring; arrow keys nudge it.
 * The value is written as the page applies it (CSS object-position), which
 * keeps that point inside every crop the page makes.
 */
export function FocusPicker({ url, focus, onFocus, alt }: { url: string; focus: string | null | undefined; onFocus: (css: string) => void; alt: string }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const point = cssToFocus(focus);

  const place = useCallback((clientX: number, clientY: number) => {
    const box = imgRef.current?.getBoundingClientRect();
    if (!box || !box.width || !box.height) return;
    const x = Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100));
    const y = Math.min(100, Math.max(0, ((clientY - box.top) / box.height) * 100));
    onFocus(focusToCss({ x, y }));
  }, [onFocus]);

  useEffect(() => {
    if (!dragging) return;
    const move = (event: PointerEvent) => place(event.clientX, event.clientY);
    const up = () => setDragging(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [dragging, place]);

  const nudge = (event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 10 : 2;
    const next: Focus = { ...point };
    if (event.key === 'ArrowLeft') next.x -= step;
    else if (event.key === 'ArrowRight') next.x += step;
    else if (event.key === 'ArrowUp') next.y -= step;
    else if (event.key === 'ArrowDown') next.y += step;
    else return;
    event.preventDefault();
    onFocus(focusToCss({ x: Math.min(100, Math.max(0, next.x)), y: Math.min(100, Math.max(0, next.y)) }));
  };

  return (
    <div className="relative block w-full select-none">
      <img
        ref={imgRef}
        src={mediaUrl(url)}
        alt={alt}
        draggable={false}
        className="block h-auto w-full cursor-crosshair"
        onPointerDown={event => { start.current = { x: event.clientX, y: event.clientY }; }}
        onPointerUp={event => {
          const origin = start.current;
          start.current = null;
          if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < 8) place(event.clientX, event.clientY);
        }}
      />
      <button
        type="button"
        aria-label={`Focal point, ${Math.round(point.x)}% across and ${Math.round(point.y)}% down. Arrow keys move it.`}
        onKeyDown={nudge}
        onPointerDown={event => { event.preventDefault(); event.currentTarget.focus(); setDragging(true); }}
        className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/60"
        style={{ left: `${point.x}%`, top: `${point.y}%`, touchAction: 'none' }}
      >
        <span aria-hidden className="block h-7 w-7 rounded-full border-2 border-tea-text" style={{ boxShadow: '0 0 0 2px rgb(var(--tea-bg-rgb) / 0.55), inset 0 0 0 2px rgb(var(--tea-bg-rgb) / 0.35)' }} />
      </button>
    </div>
  );
}
