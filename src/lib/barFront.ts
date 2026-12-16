import { useSyncExternalStore } from 'react';

/**
 * A bar word always opens its section's front page (Adrian, 2026-12-16:
 * "Shop always takes you home to the shop"). Only on the front itself, with
 * nothing narrowing it and no tea open over it, does the tap scroll to the top.
 */
export function barTapScrollsOnly(front: string, pathname: string, search: string, hasBackground: boolean): boolean {
  return pathname === front && !search && !hasBackground;
}

// A page that keeps its filters in its own state (the shop) stays mounted when
// the address moves within it, so a bar tap also hands it a new key: it opens
// fresh, filters cleared, exactly as the front page.
const opens = new Map<string, number>();
const listeners = new Set<() => void>();

/** Open `front` fresh: pages keyed by `useFrontKey(front)` remount. */
export function reopenFront(front: string): void {
  opens.set(front, (opens.get(front) ?? 0) + 1);
  listeners.forEach(listener => listener());
}

/** How many times a bar word has reopened `front`. */
export function frontOpenings(front: string): number {
  return opens.get(front) ?? 0;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Changes each time a bar word reopens `front`; use it as the page's key. */
export function useFrontKey(front: string): number {
  return useSyncExternalStore(subscribe, () => frontOpenings(front), () => 0);
}
