import { Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { TAG_LIST_HREF } from './teaTagList';

const TeaTagList = lazy(() => import('./TeaTagList'));

/** The rooms that hold a `TagListDoor`, so the list opens over them. */
const ROOMS = ['/admin/stock', '/admin/compass'];

/** Tags to print, over the room that asked for it (`?tags=1`, a step). */
export function TagListDoor() {
  const [open] = useStepParam('tags');
  return open === '1' ? createPortal(<Suspense fallback={null}><TeaTagList /></Suspense>, document.body) : null;
}

/** Opens Tags to print where the person already is; from anywhere else, in Curate.
 *  An open tea gives its place to the list (its sheet would swallow the taps), and Back brings it again. */
export function useOpenTagList() {
  const { pathname } = useLocation();
  const [, setTags] = useStepParam('tags');
  const navigate = useNavigate();
  return () => { if (ROOMS.includes(pathname)) setTags('1', { drop: ['panel', 'entry'] }); else navigate(TAG_LIST_HREF); };
}

/** Where Back lands when a step was opened from a link: the same place without it. */
export function useAddressWithout(key: string) {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const under = new URLSearchParams(params);
  under.delete(key);
  return `${pathname}${under.size ? `?${under}` : ''}`;
}
