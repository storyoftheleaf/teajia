/**
 * The plate: the head of every Wisdom page, and the corner of the web on a tea page
 * (Adrian, 2026-12-23 10:06, the mix he chose: "the direction with the photos in the
 * mountains"; its order, 2026-12-29). The line of places or kinds it sits in, its picture,
 * and its ties as photo cards drawn to it by gold threads. "Walk the web" opens the map
 * on it. Inside the full-screen map a plate is the panel a tap opens (12:50: "Yes, that
 * works"), and its ties pick inside the map.
 */
import React, { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ThumbImage } from '../../components/shared/ThumbImage';
import { brushName, chainOf, mapHref, teasUnder, type NodeKind, type Web } from '../../wisdom/web';
import { groupsFor, type Group } from './webDraw';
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
const TieCard: React.FC<{ web: Web; id: string; cap: string; onPick?: (id: string) => void }> = ({ web, id, cap, onPick }) => {
  const node = web.N.get(id)!;
  const picture = thumbOf(web, id);
  const brush = brushName(node);
  const under = node.kind === 'tea' ? 0 : teasUnder(web, id).length;
  const sub = [cap, node.cn, under > 0 && plural(under, 'tea')];
  const href = node.href ?? mapHref(id);
  const inner = (
    <>
      <span className={`plate-thumb${picture ? '' : ' is-brush'}`} aria-hidden>
        {picture && <ThumbImage src={picture} size={54} />}
        {picture ? ((node.kind === 'place' || node.kind === 'plant') && brush ? <b>{brush.slice(0, 2)}</b> : null) : (brush.slice(0, 2) || node.short.slice(0, 1))}
      </span>
      <span className="min-w-0">
        <span className="plate-card-name">{node.short}</span>
        <span className="plate-card-sub">
          {sub[0] && <span className="plate-card-cap">{sub[0]}</span>}
          {sub[1] && <span className="plate-card-cn" lang="zh">{sub[1]}</span>}
          {sub[2] && <span>{sub[2]}</span>}
        </span>
      </span>
    </>
  );
  return onPick
    ? <button type="button" className="plate-card text-left" onClick={() => onPick(id)}>{inner}</button>
    : <Link to={href} className="plate-card">{inner}</Link>;
};

/** The ties of one thing, grouped by their names, as cards; notes as small words. */
export const TieCards: React.FC<{ web: Web; at: string; maxTeas?: number; knots?: boolean; inMap?: InMap; heading?: 'h2' | 'h3'; groups?: Group[] }> = ({ web, at, maxTeas = 8, knots, inMap, heading: Heading = 'h3', groups: given }) => {
  const groups = useMemo(() => given ?? groupsFor(web, at, { maxTeas }), [given, web, at, maxTeas]);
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
              {group.ids.map(id => <TieCard key={id} web={web} id={id} cap={capWord(group.cap)} onPick={inMap?.onPick} />)}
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
function useThreads(body: React.RefObject<HTMLDivElement | null>, hero: React.RefObject<HTMLElement | null>, key: string, off = false) {
  const [paths, setPaths] = useState<{ d: string[]; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const draw = () => {
      if (off || !body.current || !hero.current || window.innerWidth < 1024) { setPaths(null); return; }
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

/** Everything a plate shows about one thing in the web. */
function usePlate(at: string | undefined, chineseName?: string) {
  const web = useWebData();
  const settled = usePicturesSettled();
  const isOwner = useAppStore(selectIsOwnerTier);
  const photos = useWisdomPhotos().data?.photos;
  const node = at ? web.N.get(at) : undefined;
  if (!node) return { web, node: undefined, brush: chineseName ? brushName({ cn: chineseName }) : '', chain: [], waiting: false, mayAddPhoto: false };
  // A country whose own page carries the same name (Taiwan) is said once.
  const chain = [...chainOf(web, node.id)].reverse().filter((id, i, all) => web.N.get(id)?.short !== web.N.get(all[i + 1] ?? node.id)?.short);
  const made = web.E.filter(tie => tie.b === node.id && tie.k === 'made').map(tie => web.N.get(tie.a)?.photo).find(Boolean);
  const picture = node.photo ?? made ?? pictureOf(web, node.id);
  const ownPhoto = photos?.[node.id];
  return {
    web, node, chain, picture, ownPhoto,
    brush: brushName({ ...node, cn: chineseName ?? node.cn }),
    // No photo of its own yet: its tea type's leaf, faded back so nobody takes it for this one.
    standIn: picture || !settled ? undefined : node.leaf,
    // Which picture it will be is still being asked, but there will be one: its place is kept.
    waiting: !picture && !settled && Boolean(node.leaf),
    mayAddPhoto: isOwner && settled && Boolean(!picture || ownPhoto),
  };
}

const PlatePicture: React.FC<{ picture?: string; standIn?: string }> = ({ picture, standIn }) => (
  <>
    {picture && <div className="plate-photo" style={{ backgroundImage: `url("${picture}")` }} />}
    {standIn && <div className="plate-photo is-stand-in" style={{ backgroundImage: `url("${standIn}")` }} />}
    <div className={`plate-shade${standIn ? ' is-stand-in' : ''}`} />
  </>
);

/** The line of places or kinds a thing sits in, itself last. */
const Lineage: React.FC<{ web: Web; ids: string[]; at: string; onPick?: (id: string) => void }> = ({ web, ids, at, onPick }) => (
  <nav aria-label="What it belongs to" className="plate-lineage">
    {[...ids, at].map((id, index) => {
      const step = web.N.get(id)!;
      const inner = <><b aria-hidden>{brushName(step)}</b><span>{step.short}</span></>;
      return (
        <React.Fragment key={id}>
          {index > 0 && <i className="plate-thread" aria-hidden />}
          {onPick && id !== at
            ? <button type="button" className="plate-step tap-target" onClick={() => onPick(id)}>{inner}</button>
            : id === at || !step.href
            ? <span className={`plate-step${id === at ? ' is-here' : ''}`}>{inner}</span>
            : <Link to={step.href} className="plate-step tap-target">{inner}</Link>}
        </React.Fragment>
      );
    })}
  </nav>
);

/** Inside the full-screen map: the panel a tap opens. */
export const WisdomPlate: React.FC<{ at: string; kind: string; title: string; chineseName?: string; inMap: InMap }> = ({ at, kind, title, chineseName, inMap }) => {
  const { web, node, chain, brush, picture, standIn } = usePlate(at, chineseName);
  if (!node) return null;
  const teas = teasUnder(web, at).length;
  const ties = groupsFor(web, at).reduce((sum, group) => sum + group.ids.length + (group.more ?? 0), 0);
  return (
    <header className="wisdom-plate is-panel">
      {chain.length > 0 && <Lineage web={web} ids={chain} at={at} onPick={inMap.onPick} />}
      <div className="plate-body">
        <div className="plate-hero">
          <PlatePicture picture={picture} standIn={standIn} />
          <div className="plate-words">
            {brush && <div className={`plate-brush${[...brush].length > 3 ? ' is-long' : ''}`} lang="zh">{brush}</div>}
            <div className="plate-kind">{kind}</div>
            <h2 className="plate-title">{title}</h2>
            {(ties > 0 || teas > 0) && (
              <div className="plate-count">{[ties > 0 && plural(ties, 'tie'), teas > 0 && `${plural(teas, 'tea')} in the shop`].filter(Boolean).join(' · ')}</div>
            )}
            <div className="flex flex-wrap gap-2 mt-4">
              {inMap.onWalk && <button type="button" className="btn-primary btn-afloat" onClick={inMap.onWalk}>Walk here</button>}
              {node.href && <Link to={node.href} className="btn-primary btn-afloat">{node.kind === 'tea' ? 'Open the tea' : 'Open its page'}</Link>}
            </div>
          </div>
        </div>
        <TieCards web={web} at={at} knots inMap={inMap} />
      </div>
    </header>
  );
};

/** Beside the picture there is room for a few ties; the rest open on a tap. */
const FEW_TIES = 4;
const fewest = (groups: Group[]): Group[] => groups.slice(0, 3).map(({ more: _more, ...group }) => ({ ...group, ids: group.ids.slice(0, group.kind === 'tastes' ? 4 : 2) }));

const PageTies: React.FC<{ web: Web; at: string }> = ({ web, at }) => {
  const [open, setOpen] = useState(false);
  const all = useMemo(() => groupsFor(web, at), [web, at]);
  const count = all.reduce((sum, group) => sum + group.ids.length + (group.more ?? 0), 0);
  const few = useMemo(() => (count > FEW_TIES ? fewest(all) : all), [all, count]);
  const hidden = count > few.reduce((sum, group) => sum + group.ids.length, 0);
  return (
    <section aria-label="Where it sits" className={`plate-ties${count > FEW_TIES ? ' is-many' : ''}`}>
      <p className="plate-cap plate-ties-cap" aria-hidden>Where it sits</p>
      <TieCards web={web} at={at} groups={open ? all : few} knots heading="h2" />
      {hidden && (
        <button type="button" aria-expanded={open} className="plate-ties-more btn-quiet" onClick={() => setOpen(value => !value)}>
          {open ? 'Show fewer' : `Show all ${count} ties`}
        </button>
      )}
      <Link to={mapHref(at)} className="plate-walk-phone btn-primary">Walk the web from here</Link>
    </section>
  );
};

/**
 * The head of a Wisdom page (Adrian, 2026-12-29, "the way in"): its picture, its name,
 * one line, and the story the page opens on, before anything else. Its ties sit beside
 * the picture on a laptop and after the story on a phone.
 */
export const WisdomPagePlate: React.FC<{
  at?: string; kind: string; title: string; chineseName?: string; line?: string; story?: React.ReactNode;
}> = ({ at, kind, title, chineseName, line, story }) => {
  const { web, node, chain, brush, picture, standIn, waiting, mayAddPhoto, ownPhoto } = usePlate(at, chineseName);
  const body = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const tied = node !== undefined && groupsFor(web, node.id).length > 0;
  const threads = useThreads(body, hero, `${at}${web.N.size}`, !tied);
  const [, name, second] = /^(.+?)\s*\(([^)]+)\)$/.exec(title) ?? [undefined, title, undefined];
  return (
    <div className="wisdom-plate is-page">
      {node && chain.length > 0 && <Lineage web={web} ids={chain} at={node.id} />}
      <div ref={body} className={`plate-body${tied ? '' : ' is-alone'}`}>
        <header ref={hero} className={`plate-hero${picture || standIn || waiting ? '' : ' is-bare'}`}>
          {(picture || standIn || waiting) && <div className="plate-pic"><PlatePicture picture={picture} standIn={standIn} /></div>}
          {mayAddPhoto && node && <Suspense fallback={null}><WisdomPhotoButton pageId={node.id} photo={ownPhoto} /></Suspense>}
          <div className="plate-words">
            <div className="plate-kind">{kind}</div>
            <h1 className="plate-title">{name}</h1>
            {(second || brush) && <p className="plate-second">{second}{second && brush && ' '}{brush && <span lang="zh">{brush}</span>}</p>}
            {line && <p className="plate-line">{line}</p>}
            {node && tied && <Link to={mapHref(node.id)} className="plate-walk-wide btn-primary btn-afloat">Walk the web from here</Link>}
          </div>
        </header>
        {story && <div className="plate-story">{story}</div>}
        {node && tied && <PageTies web={web} at={node.id} />}
        {threads && (
          <svg className="plate-threads" aria-hidden>
            {threads.d.map(d => <path key={d} d={d} pathLength={1} />)}
            <circle cx={threads.x} cy={threads.y} r={4} />
          </svg>
        )}
      </div>
    </div>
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
