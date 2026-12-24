/**
 * The plate: the head of every Wisdom page, and the corner of the web on a tea page
 * (Adrian, 2026-12-23 10:06, the mix he chose: "the direction with the photos in the
 * mountains"). A large picture with the name in characters, the line of places or
 * kinds it sits in, and its ties as photo cards drawn to it by gold threads. A tap on
 * "Walk the web" opens the map on it. Inside the full-screen map the same plate is the
 * panel a tap opens (12:50: "Yes, that works"), and its ties pick inside the map.
 */
import React, { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ThumbImage } from '../../components/shared/ThumbImage';
import { brushName, chainOf, mapHref, teasUnder, type NodeKind, type Web } from '../../wisdom/web';
import { groupsFor } from './webDraw';
import { usePicturesSettled, useWebData } from './WisdomWeb';
import { useWisdomPhotos } from './wisdomPhotos';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { selectIsOwnerTier, useAppStore } from '../../lib/store';
import './wisdomWeb.css';

const WisdomPhotoButton = lazyWithRetry(() => import('./WisdomPhotoButton'));

const capWord = (cap: string) => cap.charAt(0).toUpperCase() + cap.slice(1);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** What a thing in the web is, in a word, for the map's plate. */
export const KIND_WORD: Record<NodeKind, string> = {
  place: 'Place', family: 'Family', type: 'Type', grade: 'Grade, mark or aroma', named: 'Named tea', plant: 'Tea plant', tea: 'Tea in the shop', note: 'Note from the cup',
};

/** Inside the map a tie is picked there, and the plate can walk the map to itself. */
export interface InMap { onPick: (id: string) => void; onWalk?: () => void }

/** The picture a thing is shown with: its own, else the first tea under it that has one. */
export function pictureOf(web: Web, id: string): string | undefined {
  const node = web.N.get(id);
  if (!node || node.kind === 'note') return undefined;
  if (node.photo) return node.photo;
  return teasUnder(web, id).map(teaId => web.N.get(teaId)?.photo).find(Boolean);
}
const thumbOf = (web: Web, id: string) => {
  const node = web.N.get(id)!;
  return pictureOf(web, id) ?? (node.kind === 'place' || node.kind === 'plant' ? undefined : node.leaf);
};

/** One tie as a card: its picture (or its characters), its name and what lies under it. */
const TieCard: React.FC<{ web: Web; id: string; onPick?: (id: string) => void }> = ({ web, id, onPick }) => {
  const node = web.N.get(id)!;
  const picture = thumbOf(web, id);
  const brush = brushName(node);
  const under = node.kind === 'tea' ? 0 : teasUnder(web, id).length;
  const sub = [node.cn, under ? plural(under, 'tea') : node.kind === 'tea' ? '' : undefined].filter(Boolean).join(' · ');
  const href = node.href ?? mapHref(id);
  const inner = (
    <>
      <span className={`plate-thumb${picture ? '' : ' is-brush'}`} aria-hidden>
        {picture && <ThumbImage src={picture} size={54} />}
        {picture ? ((node.kind === 'place' || node.kind === 'plant') && brush ? <b>{brush.slice(0, 2)}</b> : null) : (brush.slice(0, 2) || node.short.slice(0, 1))}
      </span>
      <span className="min-w-0">
        <span className="plate-card-name">{node.short}</span>
        {sub && <span className="plate-card-sub">{sub}</span>}
      </span>
    </>
  );
  return onPick
    ? <button type="button" className="plate-card text-left" onClick={() => onPick(id)}>{inner}</button>
    : <Link to={href} className="plate-card">{inner}</Link>;
};

/** The ties of one thing, grouped by their names, as cards; notes as small words. */
export const TieCards: React.FC<{ web: Web; at: string; maxTeas?: number; knots?: boolean; inMap?: InMap; heading?: 'h2' | 'h3' }> = ({ web, at, maxTeas = 8, knots, inMap, heading: Heading = 'h3' }) => {
  const groups = useMemo(() => groupsFor(web, at, { maxTeas }), [web, at, maxTeas]);
  return (
    <div className="plate-groups">
      {groups.map(group => (
        <section key={group.cap} className="plate-group">
          <Heading className="plate-cap">{knots && <i className="plate-knot" aria-hidden />}{capWord(group.cap)}</Heading>
          {group.kind === 'tastes' ? (
            <div className="flex flex-wrap gap-2">
              {group.ids.map(id => (inMap
                ? <button key={id} type="button" className="plate-note tap-target" onClick={() => inMap.onPick(id)}>{web.N.get(id)!.label}</button>
                : <Link key={id} to={mapHref(id)} className="plate-note tap-target">{web.N.get(id)!.label}</Link>))}
            </div>
          ) : (
            <div className="plate-cards">
              {group.ids.map(id => <TieCard key={id} web={web} id={id} onPick={inMap?.onPick} />)}
              {group.more ? (inMap
                ? <span className="plate-more">and {group.more} more</span>
                : <Link to={mapHref(at)} className="plate-more tap-target">and {group.more} more</Link>) : null}
            </div>
          )}
        </section>
      ))}
    </div>
  );
};

/** Gold threads from the picture to each group of ties, drawn once the cards are laid out. */
function useThreads(body: React.RefObject<HTMLDivElement | null>, hero: React.RefObject<HTMLDivElement | null>, key: string, off = false) {
  const [paths, setPaths] = useState<{ d: string[]; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const draw = () => {
      if (off || !body.current || !hero.current || window.innerWidth < 768) { setPaths(null); return; }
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
  }, [body, hero, key, off]);
  return paths;
}

/** The head of a Wisdom page as a plate. Without a place in the web it is the plain head. */
export const WisdomPlate: React.FC<{ at: string; kind: string; title: string; chineseName?: string; fallback: React.ReactNode; inMap?: InMap }> = ({ at, kind, title, chineseName, fallback, inMap }) => {
  const web = useWebData();
  const body = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const node = web.N.get(at);
  const threads = useThreads(body, hero, at + web.N.size, Boolean(inMap));
  const settled = usePicturesSettled();
  const isOwner = useAppStore(selectIsOwnerTier);
  const ownPhoto = Boolean(useWisdomPhotos().data?.photos?.[at]);
  if (!node) return <>{fallback}</>;
  // A country whose own page carries the same name (Taiwan) is said once.
  const chain = [...chainOf(web, at)].reverse().filter((id, i, all) => web.N.get(id)?.short !== web.N.get(all[i + 1] ?? at)?.short);
  const brush = brushName({ ...node, cn: chineseName ?? node.cn });
  const made = web.E.filter(tie => tie.b === at && tie.k === 'made').map(tie => web.N.get(tie.a)?.photo).find(Boolean);
  const picture = node.photo ?? made ?? pictureOf(web, at);
  // No photo of its own yet: its tea type's leaf, faded back so nobody takes it for this one.
  const standIn = picture || !settled ? undefined : node.leaf;
  const mayAddPhoto = isOwner && !inMap && settled && (!picture || ownPhoto);
  const teas = teasUnder(web, at).length;
  const ties = groupsFor(web, at).reduce((sum, group) => sum + group.ids.length + (group.more ?? 0), 0);
  return (
    <header className={`wisdom-plate${inMap ? ' is-panel' : ''}`}>
      {chain.length > 0 && (
        <nav aria-label="Where it sits" className="plate-lineage">
          {[...chain, at].map((id, index) => {
            const step = web.N.get(id)!;
            const inner = <><b aria-hidden>{brushName(step)}</b><span>{step.short}</span></>;
            return (
              <React.Fragment key={id}>
                {index > 0 && <i className="plate-thread" aria-hidden />}
                {inMap && id !== at
                  ? <button type="button" className="plate-step tap-target" onClick={() => inMap.onPick(id)}>{inner}</button>
                  : id === at || !step.href
                  ? <span className={`plate-step${id === at ? ' is-here' : ''}`}>{inner}</span>
                  : <Link to={step.href} className="plate-step tap-target">{inner}</Link>}
              </React.Fragment>
            );
          })}
        </nav>
      )}
      <div ref={body} className="plate-body">
        <div ref={hero} className="plate-hero">
          {picture && <div className="plate-photo" style={{ backgroundImage: `url("${picture}")` }} />}
          {standIn && <div className="plate-photo is-stand-in" style={{ backgroundImage: `url("${standIn}")` }} />}
          <div className={`plate-shade${standIn ? ' is-stand-in' : ''}`} />
          {mayAddPhoto && <Suspense fallback={null}><WisdomPhotoButton pageId={at} hasPhoto={ownPhoto} /></Suspense>}
          <div className="plate-words">
            {brush && <div className={`plate-brush${[...brush].length > 3 ? ' is-long' : ''}`} lang="zh">{brush}</div>}
            <div className="plate-kind">{kind}</div>
            {inMap ? <h2 className="plate-title">{title}</h2> : <h1 className="plate-title">{title}</h1>}
            {(ties > 0 || teas > 0) && (
              <div className="plate-count">{[ties > 0 && plural(ties, 'tie'), teas > 0 && `${plural(teas, 'tea')} in the shop`].filter(Boolean).join(' · ')}</div>
            )}
            {inMap ? (
              <div className="flex flex-wrap gap-2">
                {inMap.onWalk && <button type="button" className="plate-walk is-gold" onClick={inMap.onWalk}>Walk here</button>}
                {node.href && <Link to={node.href} className="plate-walk">{node.kind === 'tea' ? 'Open the tea' : 'Open its page'}</Link>}
              </div>
            ) : <Link to={mapHref(at)} className="plate-walk">Walk the web from here</Link>}
          </div>
        </div>
        <TieCards web={web} at={at} knots inMap={inMap} heading={inMap ? 'h3' : 'h2'} />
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
