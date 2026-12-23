/**
 * /wisdom/map. The Wisdom web, in the three views Adrian picked from the pictures
 * (2026-12-23 02:42): Close ties (one thing in the middle, tap to walk outward),
 * Named ties (every tie by its name, in columns, said in words when tapped) and
 * the Whole web (everything at once, the walked path in gold).
 *
 * The thing in the middle (`?at=`) and the view (`?view=`) are steps; the tie
 * switches on Named ties (`?hide=`) refine. The walked trail rides in history state.
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { useStepParam } from '../../hooks/useStepParam';
import { mapHref, type TieKind } from '../../wisdom/web';
import { PAGE, PageHead, SPACE, WisdomSubNav } from './wisdomShared';
import { CloseTies, TieKey, TieSample, useBoxWidth, useWebData } from './WisdomWeb';
import { TIE_KEY, drawNamed, drawWhole, sayTies } from './webDraw';

const START = 'c:china';
type View = 'close' | 'named' | 'whole';
const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'close', label: 'Close ties' },
  { id: 'named', label: 'Named ties' },
  { id: 'whole', label: 'Whole web' },
];

const WisdomMapPage: React.FC = () => {
  const [at] = useStepParam('at', START);
  const [rawView, setView] = useStepParam('view', 'close');
  const view: View = rawView === 'named' || rawView === 'whole' ? rawView : 'close';
  const [params, setParams] = useSearchParams();
  const web = useWebData();
  const navigate = useNavigate();
  const { state } = useLocation() as { state?: { trail?: string[] } };
  const here = web.N.has(at) ? at : START;
  const trail = useMemo(() => {
    const before = (state?.trail ?? []).filter(id => web.N.has(id));
    const cut = before.indexOf(here);
    return cut >= 0 ? before.slice(0, cut + 1) : [...before, here].slice(-6);
  }, [state, here, web]);
  const hide = params.get('hide');
  /** The tie switches stay as set while the Named ties view is walked. */
  const namedAddress = useCallback((address: string) => (hide ? `${address}&hide=${encodeURIComponent(hide)}` : address), [hide]);
  const go = useCallback((id: string, nextView?: View) => {
    const address = mapHref(id, nextView && nextView !== 'close' ? nextView : undefined);
    navigate(nextView === 'named' ? namedAddress(address) : address, { state: { trail } });
  }, [navigate, namedAddress, trail]);
  const label = web.N.get(here)?.label ?? '';
  const href = web.N.get(here)?.href;
  const [allTeas, setAllTeas] = React.useState(false);
  useEffect(() => setAllTeas(false), [here]);

  const hidden = new Set((params.get('hide') ?? '').split(',').filter(Boolean) as TieKind[]);
  const toggle = (kind: TieKind) => {
    const next = new Set(hidden);
    if (next.has(kind)) next.delete(kind); else next.add(kind);
    setParams(current => {
      const out = new URLSearchParams(current);
      if (next.size) out.set('hide', [...next].join(',')); else out.delete('hide');
      return out;
    }, { replace: true, state }); // history: refine
  };

  return (
    <article className={PAGE}>
      <Helmet>
        <title>{`${label} in the web · The Tea Wisdom Base · Teajia`}</title>
        <meta name="description" content={`${label} and what it ties to in the Tea Wisdom Base: where it sits, what kind it is, what it is found on, what it tastes of and the teas that carry it.`} />
      </Helmet>
      <WisdomSubNav active="overview" />
      <div className="mt-7">
        <PageHead kind="The web" title={label} />
      </div>
      <div className={SPACE.section}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <nav aria-label="Where you have walked" className="flex flex-wrap items-baseline gap-y-1 font-serif text-ui-15 text-tea-text-sec">
            {trail.map((id, index) => (
              <React.Fragment key={id}>
                {index > 0 && <span aria-hidden className="mx-2 opacity-60">›</span>}
                {id === here
                  ? <span className="text-tea-text">{web.N.get(id)?.short}</span>
                  : <button type="button" className="tap-target text-tea-gold hover:text-tea-gold-lt" onClick={() => go(id, view)}>{web.N.get(id)?.short}</button>}
              </React.Fragment>
            ))}
            {href && <Link to={href} className="tap-target ml-4 font-sans text-ui-13 text-tea-gold hover:text-tea-gold-lt">{here.startsWith('t:') ? 'Open the tea' : 'Read the page'}</Link>}
          </nav>
          <CapsTabs ariaLabel="Which view" tabs={VIEWS} active={view} onChange={id => setView(id === 'close' ? null : id, { state: { trail } })} />
        </div>

        {view === 'named' && (
          <NamedView hidden={hidden} toggle={toggle} selected={params.get('at') && !here.startsWith('t:') ? here : null}
            onSelect={id => (id ? go(id, 'named') : navigate(namedAddress('/wisdom/map?view=named'), { state: { trail } }))} />
        )}
        {view === 'whole' && <WholeView trail={trail} onTap={id => go(id)} />}
        {view === 'close' && (
          <>
            <div className="mt-3 rounded-xl border border-tea-border px-2 py-4 sm:px-4">
              <CloseTies web={web} at={here} onTap={id => go(id)} allTeas={allTeas} onMore={() => setAllTeas(true)} minH={280} />
            </div>
            <TieKey className="mt-4" />
          </>
        )}
      </div>
    </article>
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
    <div className="mt-4">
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

const WholeView: React.FC<{ trail: string[]; onTap: (id: string) => void }> = ({ trail, onTap }) => {
  const web = useWebData();
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const svg = useRef<SVGSVGElement>(null);
  const trailKey = trail.join('|');
  useEffect(() => {
    if (svg.current && width) drawWhole(svg.current, web, trailKey.split('|'), width, onTap);
  }, [web, width, trailKey, onTap]);
  return (
    <div ref={box} className="wisdom-web mt-3 rounded-xl border border-tea-border px-2 py-3">
      <svg ref={svg} role="group" aria-label="The whole Wisdom web" />
    </div>
  );
};

export default WisdomMapPage;
