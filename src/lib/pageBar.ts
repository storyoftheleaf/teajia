import { useLayoutEffect, useSyncExternalStore } from 'react';

// A page with a bar of its own at the top (an article's Back, title and Share;
// a person's page) uses that bar as the laptop header's second row, so the
// screen never carries three. The page says so here and DesktopHeader listens.
let bars = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Called by the part that draws a page's own top bar. */
export function usePageBar(own = true): void {
  useLayoutEffect(() => {
    if (!own) return undefined;
    bars += 1;
    emit();
    return () => { bars -= 1; emit(); };
  }, [own]);
}

/** Whether the page on screen draws its own top bar. */
export function useHasPageBar(): boolean {
  return useSyncExternalStore(subscribe, () => bars > 0, () => false);
}
