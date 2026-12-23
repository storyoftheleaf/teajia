import { useSyncExternalStore } from 'react';

/** Preview branch only (never merged as is): each bold page can be flipped back to today's page. */
type Look = 'new' | 'today';
let look: Look = 'new';
const listeners = new Set<() => void>();
export const setLook = (next: Look) => { look = next; listeners.forEach(tell => tell()); };
export const useNewLook = () => useSyncExternalStore(
  tell => { listeners.add(tell); return () => { listeners.delete(tell); }; },
  () => look === 'new',
  () => true,
);
