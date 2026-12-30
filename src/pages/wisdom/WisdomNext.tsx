/**
 * The end of every Wisdom page (Adrian, 2026-12-30, he chose "B: the next story"): one
 * photograph that opens the next story, three more close by, then the clay its tea is poured
 * in and the tea in the shop. Where it leads is worked out in wisdom/reference/nextStory.ts.
 */
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ThumbImage } from '../../components/shared/ThumbImage';
import '../../wisdom/reference/wisdomDataEager';
import { endings, type Door } from '../../wisdom/reference/nextStory';
import { brushName, chainOf, teasUnder, type Web } from '../../wisdom/web';
import { museumCard, museumClays } from '../../wisdom/yixingClayGuide';
import { yixingClayById, yixingClayHref } from '../../wisdom/yixingClays';
import { hiddenFrom, usePublicWisdomVisibility } from './publicIndexVisibility';
import { pictureOf } from './WisdomPlate';
import { usePicturesSettled, useWebData } from './WisdomWeb';
import './wisdomWeb.css';

/** A story's photograph: its own or its tea's, else that of the place it stands in. */
const photoOf = (web: Web, id: string) => pictureOf(web, id) ?? chainOf(web, id).map(above => web.N.get(above)?.photo).find(Boolean);
const leafOf = (web: Web, id: string) => web.N.get(id)?.leaf ?? chainOf(web, id).map(above => web.N.get(above)?.leaf).find(Boolean);

/** A tea in the shop to go with the page: its own, else its kind's, one with a photograph first. */
function teaFor(web: Web, ids: string[]) {
  for (const id of ids) {
    const teas = teasUnder(web, id).map(tea => web.N.get(tea)!);
    if (teas.length) return teas.find(tea => tea.photo) ?? teas[0];
  }
  return undefined;
}

const Chinese: React.FC<{ door: Door }> = ({ door }) => {
  // Set upright, so a number inside the name (印雜131) stays out of the brush.
  const brush = brushName({ cn: door.chineseName }).replace(/[\d\s]+/g, '');
  return brush ? <i lang="zh">{brush}</i> : null;
};

export const WisdomNext: React.FC<{ id: string }> = ({ id }) => {
  const web = useWebData();
  const settled = usePicturesSettled();
  const { status, states } = usePublicWisdomVisibility();
  const isHidden = useMemo(() => hiddenFrom(states), [states]);
  const ending = endings().get(id);
  // Nothing is shown of another page until what the owner has hidden is known.
  if (!ending || status !== 'ready') return null;
  const seen = (door: Door) => !isHidden({ href: door.href, at: door.id });
  const next = ending.next.find(seen);
  if (!next) return null;
  const more = ending.more.filter(door => door.id !== next.id && seen(door)).slice(0, 3);
  const photo = photoOf(web, next.id);
  const standIn = photo || !settled ? undefined : leafOf(web, next.id) ?? leafOf(web, id);
  const clay = yixingClayById(ending.clay?.id);
  const [fired] = clay ? museumClays(clay.id) : [];
  const tea = teaFor(web, [id, ...(ending.clay ? [ending.clay.tea] : []), next.id, ...chainOf(web, id).filter(above => !above.startsWith('c:'))]);
  return (
    <section aria-label="The next story" className="wisdom-next page-bleed">
      <div className="wisdom-next-open">
        {(photo ?? standIn) && <div className="wisdom-next-photo"><img src={photo ?? standIn} alt="" loading="lazy" className={photo ? undefined : 'is-stand-in'} /></div>}
        <div className="wisdom-next-words">
          <p className="wisdom-next-cap">The story goes on</p>
          <h2>{next.name}</h2>
          <Chinese door={next} />
          <p>{next.line}</p>
          <Link to={next.href} className="btn-primary btn-afloat">Read {next.name}</Link>
        </div>
      </div>
      <div className="wisdom-next-rest">
        {more.length > 0 && (
          <>
            <h3 className="wisdom-next-cap">{ending.shared ? `More from ${ending.shared}` : 'More stories close by'}</h3>
            <ul className="wisdom-next-more">
              {more.map(door => (
                <li key={door.id}><Link to={door.href}><Chinese door={door} /><span><b>{door.name}</b><span>{door.line}</span></span></Link></li>
              ))}
            </ul>
          </>
        )}
        {(clay || tea) && (
          <div className="wisdom-next-doors">
            {clay && (
              <Link to={yixingClayHref(clay.id)}>
                {fired && <span className="wisdom-next-face"><ThumbImage src={museumCard(fired)} size={300} alt="" /></span>}
                <span><small className="wisdom-next-cap">Its pot</small><b>{clay.name}</b><span>{clay.teas}</span></span>
              </Link>
            )}
            {tea?.href && (
              <Link to={tea.href}>
                {(tea.photo || brushName(tea)) && <span className="wisdom-next-face">{tea.photo ? <ThumbImage src={tea.photo} size={300} alt="" /> : <i aria-hidden>{brushName(tea).slice(0, 6)}</i>}</span>}
                <span><small className="wisdom-next-cap">In the shop</small><b>{tea.label}</b>{tea.cn && <span lang="zh">{tea.cn}</span>}</span>
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
