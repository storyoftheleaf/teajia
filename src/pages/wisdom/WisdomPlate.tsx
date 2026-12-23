/**
 * The plate: the head of every Wisdom page, and the corner of the web on a tea page
 * (Adrian, 2026-12-23 10:06, the mix he chose: "the direction with the photos in the
 * mountains"). A large picture with the name in characters, the line of places or
 * kinds it sits in, and its ties as photo cards drawn to it by gold threads. A tap on
 * "Walk the web" opens the map's rings on it.
 */
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { chainOf, mapHref, teasUnder, type Web, type WebNode } from '../../wisdom/web';
import { groupsFor } from './webDraw';
import { useWebData } from './WisdomWeb';
import './wisdomWeb.css';

const HAN = /[\u3400-\u9fff]/;
/** The characters drawn large: the name without a leading year or count. */
export function brushName(node: WebNode | undefined): string {
  const cn = node?.cn?.replace(/^[0-9０-９年代\s]+/, '') ?? '';
  return HAN.test(cn) ? cn : '';
}
const capWord = (cap: string) => cap.charAt(0).toUpperCase() + cap.slice(1);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** The picture a thing is shown with: its own, else the first tea under it that has one. */
export function pictureOf(web: Web, id: string): string | undefined {
  const node = web.N.get(id);
  if (!node || node.kind === 'note') return undefined;
  if (node.photo) return node.photo;
  return teasUnder(web, id).map(teaId => web.N.get(teaId)?.photo).find(Boolean);
}

/** One tie as a card: its picture (or its characters), its name and what lies under it. */
const TieCard: React.FC<{ web: Web; id: string }> = ({ web, id }) => {
  const node = web.N.get(id)!;
  const picture = pictureOf(web, id);
  const brush = brushName(node);
  const under = node.kind === 'tea' ? 0 : teasUnder(web, id).length;
  const sub = [node.cn, under ? plural(under, 'tea') : node.kind === 'tea' ? '' : undefined].filter(Boolean).join(' · ');
  const href = node.href ?? mapHref(id);
  return (
    <Link to={href} className="plate-card">
      <span className={`plate-thumb${picture ? '' : ' is-brush'}`} style={picture ? { backgroundImage: `url(${picture})` } : undefined} aria-hidden>
        {picture ? (node.kind === 'place' && brush ? <b>{brush.slice(0, 2)}</b> : null) : (brush.slice(0, 2) || node.short.slice(0, 1))}
      </span>
      <span className="min-w-0">
        <span className="plate-card-name">{node.short}</span>
        {sub && <span className="plate-card-sub">{sub}</span>}
      </span>
    </Link>
  );
};

/** The ties of one thing, grouped by their names, as cards; notes as small words. */
export const TieCards: React.FC<{ web: Web; at: string; maxTeas?: number; knots?: boolean }> = ({ web, at, maxTeas = 8, knots }) => {
  const groups = useMemo(() => groupsFor(web, at, { maxTeas }), [web, at, maxTeas]);
  return (
    <div className="plate-groups">
      {groups.map(group => (
        <section key={group.cap} className="plate-group">
          <h3 className="plate-cap">{knots && <i className="plate-knot" aria-hidden />}{capWord(group.cap)}</h3>
          {group.kind === 'tastes' ? (
            <div className="flex flex-wrap gap-2">
              {group.ids.map(id => <Link key={id} to={mapHref(id)} className="plate-note tap-target">{web.N.get(id)!.label}</Link>)}
            </div>
          ) : (
            <div className="plate-cards">
              {group.ids.map(id => <TieCard key={id} web={web} id={id} />)}
              {group.more ? <Link to={mapHref(at)} className="plate-more tap-target">and {group.more} more</Link> : null}
            </div>
          )}
        </section>
      ))}
    </div>
  );
};

/** Gold threads from the picture to each group of ties, drawn once the cards are laid out. */
function useThreads(body: React.RefObject<HTMLDivElement | null>, hero: React.RefObject<HTMLDivElement | null>, key: string) {
  const [paths, setPaths] = useState<{ d: string[]; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const draw = () => {
      if (!body.current || !hero.current || window.innerWidth < 768) { setPaths(null); return; }
      const B = body.current.getBoundingClientRect();
      const L = hero.current.getBoundingClientRect();
      const x = L.right - B.left; const y = L.top - B.top + L.height * 0.42;
      const d = [...body.current.querySelectorAll('.plate-knot')].map(knot => {
        const r = knot.getBoundingClientRect();
        const kx = r.left - B.left + r.width / 2; const ky = r.top - B.top + r.height / 2;
        return `M${x},${y} C${x + 60},${y} ${kx - 70},${ky} ${kx},${ky}`;
      });
      setPaths({ d, x, y });
    };
    draw();
    const observer = new ResizeObserver(draw);
    if (body.current) observer.observe(body.current);
    return () => observer.disconnect();
  }, [body, hero, key]);
  return paths;
}

/** The head of a Wisdom page as a plate. Without a place in the web it is the plain head. */
export const WisdomPlate: React.FC<{ at: string; kind: string; title: string; chineseName?: string; fallback: React.ReactNode }> = ({ at, kind, title, chineseName, fallback }) => {
  const web = useWebData();
  const body = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const node = web.N.get(at);
  const threads = useThreads(body, hero, at + web.N.size);
  if (!node) return <>{fallback}</>;
  const chain = [...chainOf(web, at)].reverse();
  const brush = brushName({ ...node, cn: chineseName ?? node.cn });
  const made = web.E.filter(tie => tie.b === at && tie.k === 'made').map(tie => web.N.get(tie.a)?.photo).find(Boolean);
  const picture = node.photo ?? made ?? pictureOf(web, at);
  const teas = teasUnder(web, at).length;
  const ties = groupsFor(web, at).reduce((sum, group) => sum + group.ids.length + (group.more ?? 0), 0);
  return (
    <header className="wisdom-plate">
      {chain.length > 0 && (
        <nav aria-label="Where it sits" className="plate-lineage">
          {[...chain, at].map((id, index) => {
            const step = web.N.get(id)!;
            const inner = <><b aria-hidden>{brushName(step)}</b><span>{step.short}</span></>;
            return (
              <React.Fragment key={id}>
                {index > 0 && <i className="plate-thread" aria-hidden />}
                {id === at || !step.href
                  ? <span className={`plate-step${id === at ? ' is-here' : ''}`}>{inner}</span>
                  : <Link to={step.href} className="plate-step tap-target">{inner}</Link>}
              </React.Fragment>
            );
          })}
        </nav>
      )}
      <div ref={body} className="plate-body">
        <div ref={hero} className="plate-hero">
          {picture && <div className="plate-photo" style={{ backgroundImage: `url(${picture})` }} />}
          <div className="plate-shade" />
          <div className="plate-words">
            {brush && <div className={`plate-brush${[...brush].length > 3 ? ' is-long' : ''}`} lang="zh">{brush}</div>}
            <div className="plate-kind">{kind}</div>
            <h1 className="plate-title">{title}</h1>
            <div className="plate-count">{plural(ties, 'tie')} · {plural(teas, 'tea')} in the shop</div>
            <Link to={mapHref(at)} className="plate-walk">Walk the web from here</Link>
          </div>
        </div>
        <TieCards web={web} at={at} knots />
        {threads && (
          <svg className="plate-threads" aria-hidden>
            {threads.d.map(d => <path key={d} d={d} pathLength={1} />)}
            <circle cx={threads.x} cy={threads.y} r={4} />
          </svg>
        )}
      </div>
    </header>
  );
};

/** The corner of the web on a tea page: its ties as cards and the way onto the map. */
export const WebCorner: React.FC<{ at: string; className?: string }> = ({ at, className = '' }) => {
  const web = useWebData();
  if (!web.N.has(at) || !groupsFor(web, at).length) return null;
  return (
    <section className={`wisdom-plate ${className}`} aria-label="In the web">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="plate-cap">In the web</h2>
        <Link to={mapHref(at)} className="plate-walk-link tap-target">Walk the web</Link>
      </div>
      <div className="mt-3"><TieCards web={web} at={at} maxTeas={5} /></div>
    </section>
  );
};

export default WebCorner;
