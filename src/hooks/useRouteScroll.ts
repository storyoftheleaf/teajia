import { useEffect, useRef } from 'react';
import { useNavigationType, type Location } from 'react-router-dom';
import { restoreWindowScroll } from '../lib/restoreWindowScroll';

// A new page starts at the top; Browser Back and Forward return the reader to
// where they were on that page (a story they left for a byline, a long list),
// keyed by the history entry, so a fresh visit to the same page still starts
// at the top.
//
// Product-modal navigations are exempt: opening/swiping (new location has a
// background) and closing (previous one had a background) keep the shop
// mounted underneath, so its scroll position must survive untouched.
export function useRouteScroll(location: Location, hasBackground: boolean, restoreReadingOffset = false) {
  const navigationType = useNavigationType();
  const lastPathname = useRef(location.pathname);
  const lastHadBackground = useRef(hasBackground);
  const entryScroll = useRef<Record<string, number>>({});
  const stopRestore = useRef<(() => void) | null>(null);
  // Each entry's place is kept as the reader scrolls. Reading scrollY once the
  // next page has rendered would get a height the browser already clamped to
  // the shorter page. The entry being shown is set while rendering, so the
  // clamp's own scroll counts against the new entry, never the one left.
  const shownKey = useRef(location.key);
  shownKey.current = location.key;
  useEffect(() => {
    const keep = () => { entryScroll.current[shownKey.current] = window.scrollY; };
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, []);
  // A restore still retrying must not pull the reader on a page they have left.
  useEffect(() => () => stopRestore.current?.(), []);
  useEffect(() => {
    if (lastPathname.current !== location.pathname) {
      stopRestore.current?.();
      stopRestore.current = null;
      lastPathname.current = location.pathname;
      // Magazine links save their departure synchronously. The reader restores
      // that exact offset after current content mounts and has enough height.
      if (!hasBackground && !lastHadBackground.current && !(navigationType === 'POP' && restoreReadingOffset)) {
        const saved = navigationType === 'POP' ? entryScroll.current[location.key] : undefined;
        if (saved) stopRestore.current = restoreWindowScroll(saved);
        else window.scrollTo(0, 0);
      }
    }
    lastHadBackground.current = hasBackground;
  }, [location.pathname, location.key, hasBackground, navigationType, restoreReadingOffset]);
}
