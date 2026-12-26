import { useCallback, useState, useTransition } from 'react';
import { useLocation, useSearchParams, type SetURLSearchParams } from 'react-router-dom';

/** This address without some keys: where Back lands when a step was opened from a link. */
export function addressWithout(pathname: string, search: string, keys: string[]): string {
  const under = new URLSearchParams(search);
  keys.forEach(key => under.delete(key));
  return `${pathname}${under.size ? `?${under}` : ''}`;
}

export function useAddressWithout(key: string) {
  const { pathname, search } = useLocation();
  return addressWithout(pathname, search, [key]);
}

/**
 * Reads the address as it is now, not as it was last drawn. BrowserRouter
 * writes the address at once but draws it in a transition, so on a busy phone a
 * second tap can land in between. Working from the drawn address then ignored
 * that tap, or put back what the first one had just taken away.
 */
function useLiveParams(params: URLSearchParams) {
  const { pathname } = useLocation();
  return useCallback(() => {
    // Already on the way to another page: its keys are not this screen's.
    const live = window.location.pathname === pathname;
    return new URLSearchParams(live ? window.location.search : params);
  }, [pathname, params]);
}

/**
 * `useSearchParams` for a screen that changes several keys in one move. The
 * updater form gets the live address (see useLiveParams), so a quick second tap
 * builds on the first instead of undoing it.
 */
export function useLiveSearchParams(): [URLSearchParams, SetURLSearchParams] {
  const [params, setParams] = useSearchParams();
  const liveParams = useLiveParams(params);
  const set = useCallback<SetURLSearchParams>(
    (next, options) => setParams(typeof next === 'function' ? next(liveParams()) : next, options),
    [liveParams, setParams],
  );
  return [params, set];
}

/**
 * The one way an admin screen records where the person is.
 *
 * A tab, a screen, an open record or panel is a STEP: it lives in the address
 * and is its own history entry, so the browser's back and forward (and the
 * admin's Back row) walk through it. Typing, filters and sorting REFINE the
 * page in place: they live in the address too, so a link or a reload keeps
 * them, but they replace the current entry rather than flood history.
 *
 * Rule and reasons: CLAUDE.md, "Back and forward". Guard:
 * src/admin/guards/historySteps.test.ts.
 *
 *   const [tab, setTab] = useStepParam('tab', 'customers');
 *   setTab('sources');                    // a step: back returns to customers
 *   const [q, setQ] = useInputParam('q');
 *   setQ(text);                           // a refinement: no new history entry
 *
 * `drop` removes other keys in the same move. Two setters called one after the
 * other both hold, but each is its own step, so use `drop` for one move.
 *
 * `null` or '' removes the key. Other keys in the address are kept
 * unless `only` is set, which writes this key alone (a tab change that should
 * drop the previous tab's filters).
 */
export function useStepParam(key: string, fallback = '') {
  const [params, setParams] = useSearchParams();
  const value = params.get(key) ?? fallback;
  const liveParams = useLiveParams(params);
  const set = useCallback(
    (next: string | null, options: { refine?: boolean; only?: boolean; state?: unknown; drop?: string[] } = {}) => {
      const current = liveParams();
      // Choosing what is already showing is not a step.
      const same = (next || fallback) === (current.get(key) ?? fallback);
      if (same && !options.drop?.some(other => current.has(other))) return;
      const out = options.only ? new URLSearchParams() : current;
      if (next === null || next === '') out.delete(key);
      else out.set(key, next);
      options.drop?.forEach(other => out.delete(other));
      setParams(out, { replace: options.refine || same, state: options.state });
    },
    [key, fallback, liveParams, setParams],
  );
  return [value, set] as const;
}

/**
 * A controlled filter must echo each input immediately. BrowserRouter writes
 * the address now but renders it in a transition. Keep the draft only while
 * that update is pending, so Back, reload and external resets win afterwards.
 */
export function useInputParam(key: string, drop: string[] = []) {
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState('');
  const [pending, startTransition] = useTransition();
  function set(value: string) {
    // A second filter can change before the first one has rendered.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    drop.forEach(other => next.delete(other));
    setDraft(value);
    startTransition(() => setParams(next, { replace: true })); // history: refine
  }
  return [pending ? draft : params.get(key) ?? '', set] as const;
}
