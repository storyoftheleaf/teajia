import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Helmet } from 'react-helmet-async';
import { EmblemLoader } from '../../components/shared/EmblemLoader';

/** Recheck a reading view when it becomes visible again or recovers its network. */
export function usePublicationResume(recheck?: () => Promise<unknown>): boolean {
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (!recheck) return;
    let active = true;
    let inFlight = false;
    let checkAgain = false;
    let suspended = false;
    const suspend = () => {
      if (suspended) return;
      suspended = true;
      // Commit before the browser freezes the document for Back/Forward.
      flushSync(() => setChecking(true));
    };
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      suspended = false;
      if (inFlight) {
        checkAgain = true;
        return;
      }
      inFlight = true;
      setChecking(true);
      void (async () => {
        do {
          checkAgain = false;
          await recheck().catch(() => {});
        } while (active && !suspended && checkAgain);
        inFlight = false;
        if (active && !suspended) setChecking(false);
      })();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
      else suspend();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('online', refresh);
    };
  }, [recheck]);
  return recheck !== undefined && checking;
}

const PublicationChecking = createContext(false);

/** Share portals sit outside the reader DOM, but still need its current gate. */
export function usePublicationChecking() {
  return useContext(PublicationChecking);
}

// Crawler and curated browser shells can carry approved metadata from Pages.
// Temporarily detach it with the reading view. A curated page can reuse that
// fixed document's metadata when its own route is confirmed again. A dynamic
// edition instead gets metadata from the article the browser just verified.
function useEditorialHead(checking: boolean) {
  const path = typeof window === 'undefined' ? '' : window.location.pathname;
  const withheld = useRef<{ path: string; tags: HTMLMetaElement[] } | undefined>(undefined);
  useLayoutEffect(() => {
    if (checking) {
      const tags = withheld.current?.path === path ? withheld.current.tags : [];
      for (const tag of document.head.querySelectorAll<HTMLMetaElement>('meta[data-editorial-head]')) {
        if (path.startsWith('/read/') && tag.dataset.editorialHead === path) tags.push(tag);
        tag.remove();
      }
      withheld.current = { path, tags };
    } else if (withheld.current) {
      if (withheld.current.path === path) document.head.append(...withheld.current.tags);
      withheld.current = undefined;
    }
  }, [checking, path]);
}

/** Leave the reading position and rendered dimensions in place while checking. */
export function PublicationCheck({ checking, children, pendingTitle = 'Read · Teajia' }: {
  checking: boolean;
  children: ReactNode;
  pendingTitle?: string;
}) {
  useEditorialHead(checking);
  return (
    <PublicationChecking.Provider value={checking}>
      <div style={checking ? { visibility: 'hidden' } : undefined} inert={checking || undefined}>
        {children}
      </div>
      {checking && (
        <>
          <Helmet defer={false}><title>{pendingTitle}</title></Helmet>
          <EmblemLoader className="fixed inset-0" />
        </>
      )}
    </PublicationChecking.Provider>
  );
}
