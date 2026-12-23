/**
 * /wisdom/map. The Wisdom web as Adrian chose it (2026-12-23 10:06, the mix): the whole
 * web as a band glowing over where you are, and below it the rings, one thing in the
 * middle and its ties around it; a tap glides the tapped thing into the middle. The
 * named ties stay a second view (his pick at 02:42).
 *
 * The thing in the middle (`?at=`) and the view (`?view=`) are steps; the tie
 * switches on Named ties (`?hide=`) refine. The walked trail rides in history state.
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { useStepParam } from '../../hooks/useStepParam';
import { chainOf, mapHref, type TieKind, type Web } from '../../wisdom/web';
import { WisdomSubNav, PAGE, SPACE } from './wisdomShared';
import { brushName } from './WisdomPlate';
import { TieSample, useBoxWidth, useWebData } from './WisdomWeb';
import { TIE_KEY, drawNamed, drawNight, drawRings, sayTies } from './webDraw';
import './wisdomWeb.css';

const START = 'c:china';
type View = 'rings' | 'named';
const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'rings', label: 'Rings' },
  { id: 'named', label: 'Named ties' },
];

const WisdomMapPage: React.FC = () => {
  const [at] = useStepParam('at', START);
  const [rawView, setView] = useStepParam('view', 'rings');
  const view: View = rawView === 'named' ? 'named' : 'rings';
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
    const address = mapHref(id, nextView === 'named' ? 'named' : undefined);
    navigate(nextView === 'named' ? namedAddress(address) : address, { state: { trail } });
  }, [navigate, namedAddress, trail]);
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
    }, { replace: true, state }); // history: refine
  };
  const brush = brushName(node);

  return (
    <article className={PAGE}>
      <Helmet>
        <title>{`${label} in the web · The Tea Wisdom Base · Teajia`}</title>
        <meta name="description" content={`${label} and what it ties to in the Tea Wisdom Base: where it sits, what kind it is, what it is found on, what it tastes of and the teas that carry it.`} />
      </Helmet>
      <WisdomSubNav active="overview" />
      <NightBand web={web} at={here} trail={trail} onTap={id => go(id, view)} />
      <header className="ring-head">
        <div className="plate-kind">The web</div>
        <h1 className="ring-title">{node?.short ?? label}{brush && <span className="ring-title-cn" lang="zh">{brush}</span>}</h1>
        <nav aria-label="Where it sits" className="ring-path">
          {[...chainOf(web, here)].reverse().map(id => (
            <React.Fragment key={id}>
              <button type="button" className="tap-target" onClick={() => go(id, view)}>{web.N.get(id)?.short}</button>
              <span aria-hidden> · </span>
            </React.Fragment>
          ))}
          <span>{node?.short}</span>
        </nav>
        {node?.href && <Link to={node.href} className="plate-walk-link tap-target">{here.startsWith('t:') ? 'Open the tea' : 'Open its page'}</Link>}
      </header>
      <div className={`${SPACE.section} flex justify-center`}>
        <CapsTabs ariaLabel="Which view" tabs={VIEWS} active={view} onChange={id => setView(id === 'rings' ? null : id, { state: { trail } })} />
      </div>
      {view === 'named' ? (
        <NamedView hidden={hidden} toggle={toggle} selected={params.get('at') && !here.startsWith('t:') ? here : null}
          onSelect={id => (id ? go(id, 'named') : navigate(namedAddress('/wisdom/map?view=named'), { state: { trail } }))} />
      ) : (
        <Rings web={web} at={here} onTap={id => go(id)} />
      )}
    </article>
  );
};

/** The whole web as a band across the top, glowing around where you are. */
const NightBand: React.FC<{ web: Web; at: string; trail: string[]; onTap: (id: string) => void }> = ({ web, at, trail, onTap }) => {
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const svg = useRef<SVGSVGElement>(null);
  const trailKey = trail.join('|');
  useEffect(() => {
    if (!svg.current || !width) return;
    drawNight(svg.current, web, at, trailKey.split('|'), { width, height: width < 640 ? 240 : 340 }, onTap);
  }, [web, at, trailKey, width, onTap]);
  return (
    <div ref={box} className="wisdom-web night-band mt-6">
      <div className="night-caption"><span className="plate-kind">The whole web</span></div>
      <svg ref={svg} preserveAspectRatio="xMidYMid slice" role="group" aria-label="The whole Wisdom web" />
    </div>
  );
};

const Rings: React.FC<{ web: Web; at: string; onTap: (id: string) => void }> = ({ web, at, onTap }) => {
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (svg.current && width) drawRings(svg.current, web, at, width, onTap);
  }, [web, at, width, onTap]);
  return (
    <div ref={box} className="wisdom-web mt-2">
      <svg ref={svg} role="group" aria-label={`${web.N.get(at)?.label ?? ''} and its ties`} />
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

export default WisdomMapPage;
