import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react';

// Hold a line, then drag it up or down (Adrian, 2026-11-29: "if I want Hangjia
// to be lower and Lydia to be higher, I can move them around"). A plain tap
// still does what the line does, and a quick swipe still scrolls: the line only
// lifts after it has been held still for a moment. While lifted it follows the
// finger and the other lines slide aside to show where it will land.

const HOLD_MS = 350;
/** A finger that moves this far before the hold ends is scrolling, not holding. */
const SLOP_PX = 8;

/** Where each line's middle sat when the line lifted: the lines slide while it moves, so they are not measured again. */
type Held = { key: string; x: number; y: number; pointer: number; el: HTMLElement; mids?: number[]; boxes?: DOMRect[]; scroll?: number };

/** Moves `key` to the insertion point `to` (0 = before the first line). */
export function moveKey(keys: readonly string[], key: string, to: number): string[] {
  const from = keys.indexOf(key);
  if (from < 0) return [...keys];
  const next = keys.filter(k => k !== key);
  next.splice(Math.max(0, Math.min(next.length, to > from ? to - 1 : to)), 0, key);
  return next;
}

/** Puts `items` in the saved order; anything not saved keeps its place after them. */
export function inSavedOrder<T>(items: readonly T[], keyOf: (item: T) => string, saved: readonly string[] | null): T[] {
  if (!saved || saved.length === 0) return [...items];
  const rank = new Map(saved.map((key, index) => [key, index]));
  return items
    .map((item, index) => ({ item, index, rank: rank.get(keyOf(item)) }))
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.index - b.index)
    .map(entry => entry.item);
}

/**
 * Drag to reorder a list of lines. Spread `itemProps(key)` on each line; the
 * lines must share one parent. `onReorder` gets every key in the new order.
 */
export function useDragReorder(keys: readonly string[], onReorder: (next: string[]) => void, { layout = 'list' }: {
  /** `grid`: tiles that wrap (photos); the held tile follows the finger both ways and the others slide to their new places. */
  layout?: 'list' | 'grid';
} = {}) {
  const [drag, setDrag] = useState<{ key: string; over: number; dx: number; dy: number; height: number } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const held = useRef<Held | null>(null);
  const timer = useRef<number | null>(null);
  const dropped = useRef(false);
  // The frame a new order lands, nothing slides: each line is already where it ends up.
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!settling) return;
    const frame = window.requestAnimationFrame(() => setSettling(false));
    return () => window.cancelAnimationFrame(frame);
  }, [settling]);

  const clearTimer = () => { if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => clearTimer, []);

  // While a line is lifted the page must not scroll under the finger.
  const lifted = drag !== null;
  useEffect(() => {
    if (!lifted) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    window.addEventListener('touchmove', stop, { passive: false });
    return () => window.removeEventListener('touchmove', stop);
  }, [lifted]);

  const measure = (now: Held) => {
    const parent = now.el.parentElement;
    const lines = parent ? Array.from(parent.querySelectorAll<HTMLElement>(':scope > [data-reorder-key]')) : [];
    now.boxes = lines.map(line => line.getBoundingClientRect());
    now.mids = now.boxes.map(box => box.top + box.height / 2);
    now.scroll = parent?.scrollTop ?? 0;
  };
  const insertionAt = (now: Held, y: number, x = 0): number => {
    if (layout === 'grid') {
      // The tile nearest the finger: before it when the finger is on its first half.
      const boxes = now.boxes ?? [];
      let best = 0; let bestDistance = Infinity;
      boxes.forEach((box, index) => {
        const distance = Math.hypot(x - (box.left + box.width / 2), y - (box.top + box.height / 2));
        if (distance < bestDistance) { bestDistance = distance; best = index; }
      });
      const box = boxes[best];
      const from = keys.indexOf(now.key);
      const after = box ? x > box.left + box.width / 2 : false;
      const to = best + (after ? 1 : 0);
      return best === from ? from : to > from ? Math.max(to, from + 1) : to;
    }
    const scrolled = (now.el.parentElement?.scrollTop ?? 0) - (now.scroll ?? 0);
    return (now.mids ?? []).filter(mid => y + scrolled > mid).length;
  };

  const end = (keep: boolean) => {
    clearTimer();
    const now = dragRef.current;
    held.current = null;
    setDrag(null);
    if (!now) return;
    dropped.current = true;
    if (keep) {
      const next = moveKey(keys, now.key, now.over);
      if (next.some((key, index) => key !== keys[index])) { setSettling(true); onReorder(next); }
    }
  };

  /** The lifted line rides with the finger; the lines it passes step aside by its height. */
  const lineStyle = (key: string): CSSProperties | undefined => {
    if (!drag) return settling ? { transition: 'none' } : undefined;
    if (key === drag.key) return { transform: layout === 'grid' ? `translate(${drag.dx}px, ${drag.dy}px) scale(1.06)` : `translateY(${drag.dy}px)`, position: 'relative', zIndex: 2 };
    if (layout === 'grid') {
      // Each tile slides to the place it will take in the new order.
      const boxes = held.current?.boxes;
      const next = moveKey(keys, drag.key, drag.over);
      const from = keys.indexOf(key); const to = next.indexOf(key);
      const a = boxes?.[from]; const b = boxes?.[to];
      return a && b && from !== to ? { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px)` } : undefined;
    }
    const index = keys.indexOf(key);
    const from = keys.indexOf(drag.key);
    const to = drag.over > from ? drag.over - 1 : drag.over;
    if (index > from && index <= to) return { transform: `translateY(${-drag.height}px)` };
    if (index < from && index >= to) return { transform: `translateY(${drag.height}px)` };
    return undefined;
  };

  const itemProps = (key: string) => {
    return {
      'data-reorder-key': key,
      'data-dragging': drag?.key === key ? 'true' : undefined,
      style: lineStyle(key),
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        clearTimer();
        dropped.current = false;
        const el = event.currentTarget;
        held.current = { key, x: event.clientX, y: event.clientY, pointer: event.pointerId, el };
        timer.current = window.setTimeout(() => {
          timer.current = null;
          const now = held.current;
          if (!now) return;
          measure(now);
          try { now.el.setPointerCapture(now.pointer); } catch { /* the pointer already left */ }
          setDrag({ key: now.key, over: keys.indexOf(now.key), dx: 0, dy: 0, height: now.el.getBoundingClientRect().height });
          try { navigator.vibrate?.(8); } catch { /* no vibration here */ }
        }, HOLD_MS);
      },
      onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
        const now = held.current;
        if (!now) return;
        if (!dragRef.current) {
          if (Math.hypot(event.clientX - now.x, event.clientY - now.y) > SLOP_PX) { clearTimer(); held.current = null; }
          return;
        }
        setDrag({ ...dragRef.current, over: insertionAt(now, event.clientY, event.clientX), dx: event.clientX - now.x, dy: event.clientY - now.y });
      },
      onPointerUp: () => end(true),
      onPointerCancel: () => end(false),
      // The tap that ends a drag is not a tap on the line.
      onClickCapture: (event: ReactMouseEvent<HTMLElement>) => {
        if (!dropped.current) return;
        dropped.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
      // A long press would otherwise open the phone's own copy menu.
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => { if (held.current) event.preventDefault(); },
    };
  };

  return { itemProps, dragging: drag?.key ?? null };
}
