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
export function useRouteScroll(location: Location, hasBackground: boolean) {
  const navigationType = useNavigationType();
  const lastPathname = useRef(location.pathname);
  const lastKey = useRef(location.key);
  const lastHadBackground = useRef(hasBackground);
  const entryScroll = useRef<Record<string, number>>({});
  useEffect(() => {
    if (lastPathname.current !== location.pathname) {
      entryScroll.current[lastKey.current] = window.scrollY;
      lastPathname.current = location.pathname;
      if (!hasBackground && !lastHadBackground.current) {
        const saved = navigationType === 'POP' ? entryScroll.current[location.key] : undefined;
        if (saved) restoreWindowScroll(saved);
        else window.scrollTo(0, 0);
      }
    }
    lastKey.current = location.key;
    lastHadBackground.current = hasBackground;
  }, [location.pathname, location.key, hasBackground, navigationType]);
}
