import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react';

// Hold a line, then drag it up or down (Adrian, 2026-11-29: "if I want Hangjia
// to be lower and Lydia to be higher, I can move them around"). A plain tap
// still does what the line does, and a quick swipe still scrolls: the line only
// lifts after it has been held still for a moment.

const HOLD_MS = 350;
/** A finger that moves this far before the hold ends is scrolling, not holding. */
const SLOP_PX = 8;

type Held = { key: string; x: number; y: number; pointer: number; el: HTMLElement };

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
export function useDragReorder(keys: readonly string[], onReorder: (next: string[]) => void) {
  const [drag, setDrag] = useState<{ key: string; over: number } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const held = useRef<Held | null>(null);
  const timer = useRef<number | null>(null);
  const dropped = useRef(false);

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

  const insertionAt = (el: HTMLElement, y: number): number => {
    const lines = el.parentElement ? Array.from(el.parentElement.querySelectorAll<HTMLElement>(':scope > [data-reorder-key]')) : [];
    let index = 0;
    for (const line of lines) {
      const box = line.getBoundingClientRect();
      if (y > box.top + box.height / 2) index += 1;
    }
    return index;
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
      if (next.some((key, index) => key !== keys[index])) onReorder(next);
    }
  };

  const itemProps = (key: string) => {
    const index = keys.indexOf(key);
    const dropHere = drag && drag.key !== key && drag.over === index && drag.over !== keys.indexOf(drag.key) + 1;
    const dropAfter = drag && index === keys.length - 1 && drag.over === keys.length && drag.key !== key;
    return {
      'data-reorder-key': key,
      'data-dragging': drag?.key === key ? 'true' : undefined,
      'data-drop': dropHere ? 'before' : dropAfter ? 'after' : undefined,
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
          try { now.el.setPointerCapture(now.pointer); } catch { /* the pointer already left */ }
          setDrag({ key: now.key, over: keys.indexOf(now.key) });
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
        const over = insertionAt(now.el, event.clientY);
        if (over !== dragRef.current.over) setDrag({ key: now.key, over });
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
