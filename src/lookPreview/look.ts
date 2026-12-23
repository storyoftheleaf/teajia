import { useSyncExternalStore } from 'react';

/** Preview branch only (never merged as is): today's page, or which new version of it. The home page has three. */
export type Look = 0 | 1 | 2 | 3;
let look: Look = 1;
const listeners = new Set<() => void>();
export const setLook = (next: Look) => { look = next; listeners.forEach(tell => tell()); };
export const useLook = () => useSyncExternalStore<Look>(
  tell => { listeners.add(tell); return () => { listeners.delete(tell); }; },
  () => look,
  () => 1,
);
export const useNewLook = () => useLook() > 0;
