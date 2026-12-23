/**
 * /wisdom/map. The Wisdom web as Adrian chose it, full screen (2026-12-23 11:34: "much more
 * full screen"; 12:50 "Yes, that works"): the whole web fills the screen, glowing around
 * where you are. Drag to move, pinch or scroll to come closer. A tap opens that thing's
 * plate beside the web (his favourite look) without moving you; "Walk here" or a double
 * tap walks there. The named ties are the second view (his pick at 02:42).
 *
 * Where you stand (`?at=`), the open plate (`?open=`) and the view (`?view=`) are steps;
 * the tie switches on Named ties (`?hide=`) refine. The walked trail, and how many steps
 * were taken inside the map (so × leaves it in one go), ride in history state.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Helmet } from 'react-helmet-async';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useStepParam } from '../../hooks/useStepParam';
import { brushName, chainOf, mapHref, type TieKind, type Web } from '../../wisdom/web';
import { TieSample, useBoxWidth, useWebData } from './WisdomWeb';
import { KIND_WORD, WisdomPlate } from './WisdomPlate';
import { TIE_KEY, drawNamed, drawNight, panZoomNight, sayTies, zoomNight, type NightOptions } from './webDraw';
import './wisdomWeb.css';

const START = 'c:china';
type View = 'whole' | 'named';
const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'whole', label: 'Whole web' },
  { id: 'named', label: 'Named ties' },
];
interface MapState { trail?: string[]; depth?: number; direct?: boolean }

const WisdomMapPage: React.FC = () => {
  const [at] = useStepParam('at', START);
  const [open, setOpen] = useStepParam('open');
  const [rawView, setView] = useStepParam('view', 'whole');
  const view: View = rawView === 'named' ? 'named' : 'whole';
  const [params, setParams] = useSearchParams();
  const web = useWebData();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as MapState;
  const depth = state.depth ?? 0;
  /** Opened straight from a link: nothing of this site lies behind the map to step back to. */
  const direct = state.direct ?? location.key === 'default';
  useScrollLock(true);
  const here = web.N.has(at) ? at : START;
  const picked = open && web.N.has(open) ? open : null;
  const trail = useMemo(() => {
    const before = (state.trail ?? []).filter(id => web.N.has(id));
    const cut = before.indexOf(here);
    return cut >= 0 ? before.slice(0, cut + 1) : [...before, here].slice(-6);
  }, [state.trail, here, web]);
  /** How the next drawing frames the web: set by whatever asked for it. */
  const frameNext = useRef<NightOptions['frame']>('at');
  const nextState = useCallback((): MapState => ({ trail, depth: depth + 1, direct }), [trail, depth, direct]);
  const hide = params.get('hide');
  /** The tie switches stay as set while the Named ties view is walked. */
  const namedAddress = useCallback((address: string) => (hide ? `${address}&hide=${encodeURIComponent(hide)}` : address), [hide]);
  const walk = useCallback((id: string, nextView?: View) => {
    frameNext.current = 'at';
    const address = mapHref(id, nextView === 'named' ? 'named' : undefined);
    navigate(nextView === 'named' ? namedAddress(address) : `${address}&open=${encodeURIComponent(id)}`, { state: nextState() });
  }, [navigate, namedAddress, nextState]);
  /** Opens a thing's plate; from the plate or the search the web glides to it, from the web it stays put. */
  const pick = useCallback((id: string | null, from: 'web' | 'plate' = 'web') => {
    frameNext.current = from === 'web' ? 'keep' : 'picked';
    setOpen(id, { state: nextState() });
  }, [setOpen, nextState]);
  const leave = () => {
    if (!direct) navigate(-(depth + 1));
    else navigate(web.N.get(here)?.href ?? '/wisdom');
  };
  /** Escape closes the plate, then leaves the map. */
  const escape = useRef(() => {});
  escape.current = () => { if (picked) pick(null); else leave(); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') escape.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const node = web.N.get(here);
  const label = node?.label ?? '';
  const hidden = new Set((params.get('hide') ?? '').split(',').filter(Boolean) as TieKind[]);
  const toggle = (kind: TieKind) => {
    const next = new Set(hidden);
    if (next.has(kind)) next.delete(kind); else next.add(kind);
    setParams(current => {
      const out = new URLSearchParams(current);
      if (next.size) out.set('hide', [...next].join(',')); else out.delete('hide');
      return out;
    }, { replace: true, state: { ...state, direct } }); // history: refine
  };
  const brush = brushName(node);
  const plateNode = picked ? web.N.get(picked) : undefined;

  // Over the whole app, outside any page wrapper that moves or clips, so it truly fills the screen.
  return createPortal(
    <div className="wisdom-full fixed inset-0 z-takeover" role="dialog" aria-modal="true" aria-label="The Wisdom web">
      <Helmet>
        <title>{`${label} in the web · The Tea Wisdom Base · Teajia`}</title>
        <meta name="description" content={`${label} and what it ties to in the Tea Wisdom Base: where it sits, what kind it is, what it is found on, what it tastes of and the teas that carry it.`} />
      </Helmet>
      {view === 'named' ? (
        <div className="full-scroll">
          <NamedView hidden={hidden} toggle={toggle} selected={params.get('at') && !here.startsWith('t:') ? here : null}
            onSelect={id => (id ? walk(id, 'named') : navigate(namedAddress('/wisdom/map?view=named'), { state: nextState() }))} />
        </div>
      ) : (
        <NightFull web={web} at={here} trail={trail} picked={picked} frameNext={frameNext} onTap={id => pick(id)} onWalk={walk} />
      )}
      <header className="full-head">
        <button type="button" className="full-round tap-target" aria-label="Leave the map" onClick={leave}>×</button>
        <div className="min-w-0">
          <div className="plate-kind">{node ? KIND_WORD[node.kind] : 'The web'}</div>
          <h1 className="map-title">{node?.short ?? label}{brush && <span className="map-title-cn" lang="zh">{brush}</span>}</h1>
          <nav aria-label="Where it sits" className="map-path">
            {[...chainOf(web, here)].reverse().map(id => (
              <React.Fragment key={id}>
                <button type="button" className="tap-target" onClick={() => walk(id, view)}>{web.N.get(id)?.short}</button>
                <span aria-hidden> › </span>
              </React.Fragment>
            ))}
            <span>{node?.short}</span>
          </nav>
        </div>
      </header>
      <div className="full-tools">
        {view === 'whole' && <MapSearch web={web} onPick={id => pick(id, 'plate')} />}
        <CapsTabs ariaLabel="Which view" tabs={VIEWS} active={view} onChange={id => setView(id === 'whole' ? null : id, { state: nextState() })} />
      </div>
      {view === 'whole' && trail.length > 1 && (
        <nav className="full-trail" aria-label="Your walk">
          <span className="full-trail-cap">Your walk</span>
          {trail.map((id, index) => (
            <React.Fragment key={id}>
              {index > 0 && <span aria-hidden> · </span>}
              <button type="button" className={`tap-target${id === here ? ' is-here' : ''}`} onClick={() => walk(id)}>{web.N.get(id)?.short}</button>
            </React.Fragment>
          ))}
        </nav>
      )}
      {view === 'whole' && plateNode && (
        <aside className="full-panel" aria-label={plateNode.label}>
          <button type="button" className="full-round full-panel-x tap-target" aria-label="Close" onClick={() => pick(null)}>×</button>
          <WisdomPlate key={plateNode.id} at={plateNode.id} kind={KIND_WORD[plateNode.kind]} title={plateNode.label} fallback={null}
            inMap={{ onPick: id => pick(id, 'plate'), onWalk: plateNode.id === here ? undefined : () => walk(plateNode.id) }} />
        </aside>
      )}
    </div>,
    document.body,
  );
};

/** The whole web over the whole screen, with the hand free to move and zoom it. */
const NightFull: React.FC<{
  web: Web; at: string; trail: string[]; picked: string | null;
  frameNext: React.MutableRefObject<NightOptions['frame']>;
  onTap: (id: string) => void; onWalk: (id: string) => void;
}> = ({ web, at, trail, picked, frameNext, onTap, onWalk }) => {
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const trailKey = trail.join('|');
  const hands = useRef({ onTap, onWalk });
  hands.current = { onTap, onWalk };
  const lastAt = useRef(at);
  const lastWeb = useRef(web);
  const draw = useRef<(frame: NightOptions['frame']) => void>(() => {});
  draw.current = frame => {
    if (!svg.current || !size.width) return;
    const cover = picked && size.width >= 768 ? (svg.current.parentElement?.querySelector('.full-panel')?.clientWidth ?? 0) : 0;
    drawNight(svg.current, web, at, trailKey.split('|'), size, id => hands.current.onTap(id), { picked, frame, cover, onWalk: id => hands.current.onWalk(id) });
  };
  useEffect(() => {
    const read = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  useEffect(() => {
    // Back and forward between places glide too, however the step was taken.
    // So do the shop's teas arriving, which lay the web out afresh.
    draw.current(at !== lastAt.current || web !== lastWeb.current ? 'at' : frameNext.current);
    lastAt.current = at;
    lastWeb.current = web;
    frameNext.current = 'keep';
  }, [web, at, trailKey, picked, size, frameNext]);
  useEffect(() => (svg.current ? panZoomNight(svg.current, () => draw.current('keep')) : undefined), []);
  const zoom = (factor: number) => { if (svg.current) { zoomNight(svg.current, factor); draw.current('keep'); } };
  return (
    <>
      <svg ref={svg} className="full-web" preserveAspectRatio="xMidYMid slice" role="group" aria-label="The whole Wisdom web" />
      <div className={`full-zoom${picked ? ' is-covered' : ''}`}>
        <button type="button" className="full-round tap-target" aria-label="Closer" onClick={() => zoom(1.4)}>+</button>
        <button type="button" className="full-round tap-target" aria-label="Further" onClick={() => zoom(1 / 1.4)}>−</button>
        <button type="button" className="full-round tap-target" aria-label="Back to where you stand" onClick={() => draw.current('at')}>◎</button>
      </div>
    </>
  );
};

/** Find any page, tea or note in the web by its name, in English or characters. */
const MapSearch: React.FC<{ web: Web; onPick: (id: string) => void }> = ({ web, onPick }) => {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return [...web.N.values()]
      .filter(n => n.label.toLowerCase().includes(term) || (n.cn ?? '').includes(q.trim()))
      .sort((a, b) => Number(!a.label.toLowerCase().startsWith(term)) - Number(!b.label.toLowerCase().startsWith(term)) || a.label.localeCompare(b.label))
      .slice(0, 8);
  }, [web, q]);
  return (
    <div className="full-search">
      <input type="search" value={q} onChange={event => setQ(event.target.value)} placeholder="Find a tea, place or note" aria-label="Find in the web" />
      {hits.length > 0 && (
        <ul className="full-hits">
          {hits.map(n => (
            <li key={n.id}>
              <button type="button" className="tap-target" onClick={() => { setQ(''); onPick(n.id); }}>
                <span>{n.label}</span><span className="full-hit-kind">{KIND_WORD[n.kind]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const NamedView: React.FC<{
  hidden: Set<TieKind>;
  toggle: (kind: TieKind) => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
}> = ({ hidden, toggle, selected, onSelect }) => {
  const web = useWebData();
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const svg = useRef<SVGSVGElement>(null);
  const hiddenKey = [...hidden].sort().join(',');
  useEffect(() => {
    if (svg.current && width) drawNamed(svg.current, web, { width, selected, hidden: new Set(hiddenKey.split(',').filter(Boolean) as TieKind[]), onSelect });
  }, [web, width, selected, hiddenKey, onSelect]);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {TIE_KEY.map(([kind, words]) => (
          <button key={kind} type="button" aria-pressed={!hidden.has(kind)} onClick={() => toggle(kind)}
            className={`wisdom-web tap-target inline-flex items-center gap-2 rounded-full border border-tea-border px-3 py-1 font-sans text-ui-13 transition-colors ${hidden.has(kind) ? 'text-tea-text-dim opacity-60' : 'bg-tea-surface text-tea-gold'}`}>
            <TieSample kind={kind} />{words}
          </button>
        ))}
      </div>
      <p className="mt-4 font-serif text-ui-17 leading-snug text-tea-text">
        {selected ? <>{sayTies(web, selected)} <button type="button" className="tap-target ml-3 font-sans text-ui-13 text-tea-gold" onClick={() => onSelect(null)}>Show everything</button></>
          : <span className="text-tea-text-sec">Tap any name to read its ties in words.</span>}
      </p>
      <div ref={box} className="wisdom-web mt-3">
        <svg ref={svg} role="group" aria-label="Every tie by its name" />
      </div>
    </div>
  );
};

export default WisdomMapPage;
