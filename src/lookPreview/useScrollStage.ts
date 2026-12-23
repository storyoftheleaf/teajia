import { useEffect, useRef } from 'react';

/** A soft start and a soft stop, 0 to 1. */
export const ease = (value: number) => { const x = Math.max(0, Math.min(1, value)); return x * x * (3 - 2 * x); };

/**
 * A tall section whose stage stays on the screen while the page scrolls through
 * it. `draw` gets how far through it is, 0 to 1, once a frame while it moves.
 */
export function useScrollStage<T extends HTMLElement>(draw: (progress: number, section: T) => void) {
  const ref = useRef<T>(null);
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    const section = ref.current;
    if (!section) return undefined;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const box = section.getBoundingClientRect();
      const run = box.height - window.innerHeight;
      latest.current(run > 0 ? Math.max(0, Math.min(1, -box.top / run)) : 0, section);
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(paint); };
    paint();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    const watch = new ResizeObserver(ask);
    watch.observe(section);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); };
  }, []);
  return ref;
}
