/**
 * The growing places as one map to go into (Adrian, 2026-12-30: "Growing regions should be a map first.
 * Then you should be able to zoom into any of these regions grow up big and talk about them"). At rest
 * it lies at the top of the page; a click or a pinch goes into a region, then into a place, and the
 * place's own story opens on the land. The movement is the shared `LandZoomStage`; where each place
 * lies is data/tea-wisdom-source/region-map.json, the shape of the land public/land/ (scripts/region-land.py).
 *
 * The address holds where the reader is (`?at=yunnan`, `?at=jingmai-mountain`), so Back comes out of it.
 */
import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import mapped from '../../../data/tea-wisdom-source/region-map.json';
import { LandZoomStage } from '../../components/shared/landZoomStage';
import { useStepParam } from '../../hooks/useStepParam';
import { lazyPreload } from '../../lib/lazyWithRetry';
import { PAGE_LEADS } from '../../wisdom/reference/pageLeads';
import { QUIET_LINK } from './frame';
import { hiddenFrom, usePublicWisdomVisibility } from './publicIndexVisibility';
import './region-map.css';

const RegionStory = lazyPreload(() => import('./RegionStory'));

/** Raised when the land is made again, so no browser keeps the old one. */
const LAND_VERSION = 1;
const landUrl = (id: string) => `/land/${id}.bin?v=${LAND_VERSION}`;
const { regions: REGIONS, places: PLACES } = mapped;
const PAGE = '';

const Native: React.FC<{ words: string }> = ({ words }) => (words ? <i lang="zh">{words}</i> : null);
const placesIn = (places: typeof PLACES, region: string) => places.filter(place => place.in === region);

const RegionMap: React.FC = () => {
  const hold = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), engine = useRef<LandZoomStage | null>(null);
  const [at, setAt] = useStepParam('at');
  const { state } = useLocation(), navigate = useNavigate();
  const under: string[] = Array.isArray(state?.under) ? state.under : [];
  const [region, setRegion] = useState<string | null>(null), [place, setPlace] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null), [cannotDraw, setCannotDraw] = useState(false);
  // A page the owner has hidden is not on the map either.
  const { states } = usePublicWisdomVisibility();
  const isHidden = useMemo(() => { const hidden = hiddenFrom(states); return (id: string) => hidden({ href: `/wisdom/region/${id}`, at: id }); }, [states]);
  const places = useMemo(() => PLACES.filter(one => !isHidden(one.id)), [isHidden]);
  const regions = useMemo(() => REGIONS.filter(one => placesIn(places, one.id).length > 0), [places]);
  const key = places.map(one => one.id).join(' ');
  const latest = useRef({ at, under, setAt, navigate, places, regions });
  latest.current = { at, under, setAt, navigate, places, regions };
  /** The address this map wrote last, so it does not answer its own change. */
  const written = useRef<string | null>(null);

  /** Further in is a step; back to where it came from walks back; a neighbour takes this one's place. */
  const write = useCallback((id: string | null) => {
    const now = latest.current, next = id ?? PAGE, from = written.current ?? now.at;
    if (next === from) return;
    written.current = next;
    const depth = (one: string) => (one === PAGE ? 0 : REGIONS.some(each => each.id === one) ? 1 : 2);
    const back = now.under.lastIndexOf(next);
    if (back >= 0) now.navigate(back - now.under.length);
    else if (depth(next) > depth(from)) now.setAt(next, { state: { under: [...now.under, from] } });
    else now.setAt(id, { refine: true, state: { under: now.under } });
  }, []);

  const go = useCallback((id: string) => { const to = engine.current?.open(id); if (to) write(to); }, [write]);
  const up = useCallback(() => { if (engine.current?.isIn) write(engine.current.up()); }, [write]);

  useLayoutEffect(() => {
    if (!hold.current || !stage.current) return undefined;
    let made: LandZoomStage;
    try {
      made = new LandZoomStage(hold.current, stage.current, latest.current.regions, latest.current.places, landUrl, {
        onWhere: (nextRegion, nextPlace) => {
          setRegion(nextRegion);
          // The words stay while the reader leaves them.
          if (nextPlace) setPlace(nextPlace);
          if (nextRegion) void RegionStory.preload();
        },
        onSettled: write,
        onHot: setHot,
      });
    } catch { setCannotDraw(true); return undefined; }
    engine.current = made;
    return () => { made.destroy(); engine.current = null; };
  }, [key, write]);

  // Opened from a link, or by the browser's Back and Forward.
  const first = useRef(true);
  useEffect(() => {
    const opening = first.current;
    first.current = false;
    if (written.current === at || (opening && !at)) { written.current = null; return; }
    if (written.current !== null) return;
    const to = engine.current?.open(at || null, opening) ?? null;
    if (at && to !== at) latest.current.setAt(to, { refine: true, state: { under: latest.current.under } });
  }, [at]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!engine.current?.isIn) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); up(); }
    // Tab goes round what is open, never to the page hidden behind it.
    if (event.key === 'Tab') {
      const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]')].filter(one => one.getClientRects().length && getComputedStyle(one).visibility === 'visible');
      const now = stops.indexOf(document.activeElement as HTMLElement), next = event.shiftKey ? (now <= 0 ? stops.length - 1 : now - 1) : (now + 1) % stops.length;
      event.preventDefault(); stops[next]?.focus();
    }
    if ([' ', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(event.key) && !(event.target as HTMLElement).closest('button, a, [data-land-scrolls]')) event.preventDefault();
  };

  const point = (id: string) => ({
    onClick: () => go(id),
    onPointerEnter: (event: React.PointerEvent) => { if (event.pointerType === 'mouse') engine.current?.heat(id); },
    onPointerLeave: () => engine.current?.heat(null),
    onFocus: (event: React.FocusEvent) => { if (event.target.matches(':focus-visible')) engine.current?.heat(id); },
    onBlur: () => engine.current?.heat(null),
  });

  if (cannotDraw) return <h1 className="type-page-title region-map-plain">Growing Regions</h1>;

  const here = regions.find(one => one.id === region), beside = here ? placesIn(places, here.id) : [], told = places.find(one => one.id === place);
  return (
    <>
      <div ref={hold} className="region-map-hold">
        <div ref={stage} className="region-map dark" tabIndex={-1} role="group" aria-label="Map of the growing regions" onKeyDown={onKeyDown}>
          {regions.map(one => (
            <button key={one.id} type="button" data-land-pin={one.id} className="region-pin region-pin-wide" {...point(one.id)}>
              <span><b>{one.name}</b><Native words={one.native} /></span>
            </button>
          ))}
          {places.map(one => (
            <button key={one.id} type="button" data-land-pin={one.id} className="region-pin" {...point(one.id)}>
              <span><b>{one.name}</b><Native words={one.native} /></span>
            </button>
          ))}
          <div className="region-map-head" data-land-head>
            {here
              ? <h2>{here.name}<Native words={here.native} /></h2>
              : <h1 className="type-page-title">Growing Regions</h1>}
            {here && PAGE_LEADS[here.id]?.line && <p>{PAGE_LEADS[here.id].line}</p>}
            {!here && <p>Go into a place. It grows, and its story opens on the land.</p>}
            {here && here.told && !isHidden(here.id) && <Link to={`/wisdom/region/${here.id}`} className={QUIET_LINK}>The story of {here.name}</Link>}
          </div>
          <div className="region-map-beside" data-land-scrolls>
            {beside.map(one => (
              <button key={one.id} type="button" className="region-row" data-hot={hot === one.id || undefined} {...point(one.id)}>
                <b>{one.name}<Native words={one.native} /></b>
                {PAGE_LEADS[one.id]?.line && <em>{PAGE_LEADS[one.id].line}</em>}
              </button>
            ))}
          </div>
          {told && (
            <Suspense fallback={null}>
              <RegionStory key={told.id} place={told} near={placesIn(places, told.in)} go={go} />
            </Suspense>
          )}
          <button type="button" className="region-map-up icon-button tap-target" aria-label="Back" onClick={up}><ArrowLeft size={20} aria-hidden="true" /></button>
          <div className="region-map-steps">
            <button type="button" className="icon-button tap-target" aria-label="Closer" onClick={() => engine.current?.nudge(true)}><Plus size={18} aria-hidden="true" /></button>
            <button type="button" className="icon-button tap-target" aria-label="Further out" onClick={() => engine.current?.nudge(false)}><Minus size={18} aria-hidden="true" /></button>
          </div>
        </div>
      </div>
      <nav className="region-map-names dark" aria-label="Regions on the map">
        {regions.map(one => (
          <button key={one.id} type="button" className="region-row" onClick={() => go(one.id)}>
            <b>{one.name}<Native words={one.native} /></b>
            <em>{placesIn(places, one.id).slice(0, 4).map(each => each.name).join(', ')}</em>
          </button>
        ))}
      </nav>
    </>
  );
};

export default RegionMap;
