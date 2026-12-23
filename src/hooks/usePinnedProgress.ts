import { useEffect, useRef } from 'react';

/** A soft start and a soft stop, 0 to 1. */
export const softStep = (value: number) => { const x = Math.max(0, Math.min(1, value)); return x * x * (3 - 2 * x); };

/**
 * A tall section whose stage stays on the screen while the page scrolls through
 * it. `draw` is told how many screens it has moved, once a frame while it moves,
 * and writes to the elements itself, so scrolling never re-renders React. It
 * draws again after a render too, so elements that arrive late are placed.
 */
export function usePinnedProgress<T extends HTMLElement>(draw: (screens: number, section: T) => void) {
  const ref = useRef<T>(null);
  const latest = useRef(draw);
  latest.current = draw;
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    const section = ref.current;
    if (!section) return undefined;
    let frame = 0;
    const paint = () => {
      frame = 0;
      latest.current(Math.max(0, -section.getBoundingClientRect().top / window.innerHeight), section);
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(paint); };
    redraw.current = paint;
    paint();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); };
  }, []);
  useEffect(() => { redraw.current(); });
  return ref;
}
