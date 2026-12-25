import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { usePublicationChecking } from './PublicationCheck';

type LinkedReturn = { href: string; occurrence: number; keyboard: boolean; scrollY?: number };
type ReturnLink = LinkedReturn | { href?: undefined; scrollY: number };
type HistoryEntry = { key?: string; magazineReturnLink?: ReturnLink };

export function articleReturnLink(key: string): ReturnLink | undefined {
  if (typeof window === 'undefined') return;
  const entry = window.history.state as HistoryEntry | null;
  return (entry?.key ?? 'default') === key ? entry?.magazineReturnLink : undefined;
}

function linksTo(root: HTMLElement, href: string) {
  return Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(link => link.href === href);
}

/** A client-side arrival can mount a target before the browser accepts focus. */
export function focusArticleTarget(target: HTMLElement, reached: () => void, prepare?: () => void) {
  const deadline = performance.now() + 1000;
  let frame = 0;
  const stop = () => {
    window.cancelAnimationFrame(frame);
    window.removeEventListener('keydown', stop, true);
    window.removeEventListener('pointerdown', stop, true);
    window.removeEventListener('wheel', stop, true);
  };
  const attempt = () => {
    if (!target.isConnected || target.closest('[inert]')) {
      stop();
      return;
    }
    prepare?.();
    target.focus({ preventScroll: true });
    if (document.activeElement === target) {
      stop();
      reached();
    } else if (performance.now() < deadline) {
      frame = requestAnimationFrame(attempt);
    } else {
      stop();
    }
  };
  window.addEventListener('keydown', stop, true);
  window.addEventListener('pointerdown', stop, { capture: true, passive: true });
  window.addEventListener('wheel', stop, { capture: true, passive: true });
  frame = requestAnimationFrame(attempt);
  return stop;
}

/** A reading entry remembers the link it was left through, including when
 * its linked teas and the available reading height arrive after Back. */
export function useArticleReturnLink<T extends HTMLElement = HTMLDivElement>(
  track?: RefObject<HTMLDivElement | null>,
  { rememberOtherLinks = false }: { rememberOtherLinks?: boolean } = {},
) {
  const { key, pathname } = useLocation();
  const action = useNavigationType();
  const checking = usePublicationChecking();
  const root = useRef<T>(null);
  const [restores, setRestores] = useState(0);
  const completed = useRef<string | null>(null);

  useEffect(() => {
    const reopen = () => {
      if (articleReturnLink(key)) setRestores(count => count + 1);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reopen();
    };
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('popstate', reopen);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('popstate', reopen);
    };
  }, [key]);

  const remember = (event: MouseEvent<HTMLElement>) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    const reader = root.current;
    if (!reader || !link || (link.target && link.target !== '_self') || link.origin !== window.location.origin ||
      link.pathname === pathname) return;
    const entry = window.history.state as HistoryEntry | null;
    if ((entry?.key ?? 'default') !== key) return;
    // Story credits can link to a shop tab as well as an individual tea.
    const throughReaderLink = reader.contains(link) &&
      (link.pathname === '/shop' || /^\/(?:people|shop\/product)\/[^/]+\/?$/.test(link.pathname));
    if (!throughReaderLink && !rememberOtherLinks) return;
    const magazineReturnLink: ReturnLink = throughReaderLink
      ? { href: link.href, occurrence: linksTo(reader, link.href).indexOf(link), keyboard: event.detail === 0,
          scrollY: track ? undefined : window.scrollY }
      : { scrollY: window.scrollY };
    try { window.history.replaceState({ ...entry, magazineReturnLink }, ''); } catch { /* history unavailable */ }
  };

  useEffect(() => {
    if (!root.current || (action !== 'POP' && !restores) || checking) return;
    const reader = root.current;
    const saved = articleReturnLink(key);
    const attempt = key + ':' + restores;
    if (!saved || completed.current === attempt) return;

    const stop = () => {
      observer.disconnect();
      size.disconnect();
      stopFocusing?.();
      visibleLink = undefined;
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(afterFocus);
      window.clearTimeout(useAvailableHeight);
      window.removeEventListener('scroll', resume, true);
      window.removeEventListener('keydown', finish, true);
      window.removeEventListener('pointerdown', finish, true);
      window.removeEventListener('wheel', finish, true);
    };
    const finish = () => {
      completed.current = attempt;
      stop();
    };
    const scrollToSavedOffset = (offset: number, link?: HTMLAnchorElement) => {
      const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (maximum < offset - 2) {
        if (!allowAvailableHeight) return false;
        if (link) {
          // An unreachable offset after rotation can leave the nearest edge
          // behind the reader's fixed heading or phone navigation.
          link.scrollIntoView({ block: 'center', behavior: 'instant' });
          return true;
        }
      }
      const top = Math.min(offset, maximum);
      if (Math.abs(window.scrollY - top) > 2) window.scrollTo({ top, behavior: 'instant' });
      return Math.abs(window.scrollY - top) <= 2;
    };
    const resume = () => {
      if (reader.closest('[inert]')) return;
      if (saved.href === undefined) {
        if (scrollToSavedOffset(saved.scrollY)) finish();
        return;
      }
      const link = linksTo(reader, saved.href)[saved.occurrence];
      if (saved.scrollY !== undefined && !scrollToSavedOffset(saved.scrollY, link)) return;
      if (!link) {
        if (allowAvailableHeight) finish();
        return;
      }
      const carousel = track?.current;
      const panel = carousel && link.closest('[data-article-page]');
      if (carousel && panel) {
        const viewport = carousel.getBoundingClientRect();
        const difference = panel.getBoundingClientRect().left - viewport.left;
        if (Math.abs(difference) > 2) carousel.scrollBy({ left: difference, behavior: 'instant' });
      }
      if (!saved.keyboard) {
        finish();
      } else if (link !== visibleLink) {
        window.cancelAnimationFrame(afterFocus);
        stopFocusing?.();
        visibleLink = link;
        stopFocusing = focusArticleTarget(link, () => {
          if (saved.scrollY === undefined) return finish();
          // The browser may anchor the page again as the reader settles on the
          // focus frame. Recheck once after paint, unless the reader took over.
          const offset = saved.scrollY;
          afterFocus = window.requestAnimationFrame(() => {
            if (link.isConnected) scrollToSavedOffset(offset, link);
            finish();
          });
        });
      }
    };
    let afterFocus = 0;
    let allowAvailableHeight = false;
    let visibleLink: HTMLAnchorElement | undefined;
    let stopFocusing: (() => void) | undefined;
    const observer = new MutationObserver(resume);
    observer.observe(reader, { childList: true, subtree: true });
    const size = new ResizeObserver(resume);
    size.observe(reader);
    const frame = window.requestAnimationFrame(resume);
    // After late content has had time to render, fall back after rotation or replacement.
    const useAvailableHeight = window.setTimeout(() => {
      allowAvailableHeight = true;
      resume();
    }, 3000);
    window.addEventListener('scroll', resume, true);
    window.addEventListener('keydown', finish, true);
    window.addEventListener('pointerdown', finish, { capture: true, passive: true });
    window.addEventListener('wheel', finish, { capture: true, passive: true });
    return stop;
  }, [action, checking, key, restores, track]);

  return { root, remember };
}
