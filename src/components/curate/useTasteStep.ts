import { useCallback, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAdminBack } from '../../admin/hooks/useAdminBack';
import { useStepParam } from '../../hooks/useStepParam';

/**
 * The tasting as a step in the address (?taste=<Library tea id>), so Back
 * leaves it, and asks to save first when there are changes. Shared by the
 * Library and Stock's "Needs you". `on` false reads nothing.
 */
export function useTasteStep(on: boolean) {
  const { pathname, search } = useLocation();
  const [param, setParam] = useStepParam('taste');
  const [held, setHeld] = useState<string | null>(null);
  const [closeRequest, setCloseRequest] = useState(0);
  // A Back that left the tasting holds it open in the same render, so the
  // session is never remounted, and asks it to close (saving first when
  // changed). Its own Close leaves the step without holding it.
  const closing = useRef(false);
  const [last, setLast] = useState(param);
  if (last !== param) {
    setLast(param);
    if (on && last && !param && !closing.current) { setHeld(last); setCloseRequest(n => n + 1); }
    if (!param) closing.current = false;
  }
  const rest = new URLSearchParams(search);
  rest.delete('taste');
  const leave = useAdminBack(`${pathname}${rest.toString() ? `?${rest}` : ''}`);
  /** Opens a tea's tasting, or closes the one that is open (null). */
  const set = useCallback((id: string | null) => {
    if (id) { setHeld(null); setParam(id); }
    else if (param) { closing.current = true; leave(); }
    else setHeld(null);
  }, [param, setParam, leave]);
  /** The same step, now on another tea. */
  const move = useCallback((id: string) => setParam(id, { refine: true }), [setParam]); // history: refine
  return { id: on ? param || held : null, set, move, closeRequest };
}
