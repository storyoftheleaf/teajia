/**
 * The Family view of the tea plants (/wisdom/cultivars?view=family): every plant
 * in one ring, then one home opened with its names upright and the chosen
 * plant's card beside it. `?home=` and `?plant=` are steps, so Back walks them.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Cultivar } from '../../wisdom';
import { HOMES, buildFamily, greatParents } from '../../wisdom/plantFamily';
import { HowWeKnow, NativeName, PlantCard, homeCalled, homeColor, type FamilyLinks } from './PlantFamilyParts';
import { PlantRegister } from './PlantRegister';
import { PlantRings } from './PlantRings';
import { useBoxWidth } from './WisdomWeb';
import { LABEL } from './frame';
import './plant-family.css';

/** Below this the ring is a phone's, and a card opens under its own name. */
const SMALL = 640;
/** From this wide the ring has room for words on both sides of it. */
const WIDE = 1080;

const PlantFamilyView: React.FC<{
  /** Every plant a reader may see. */
  plants: readonly Cultivar[];
  /** The plants that answer the search, or null when nothing is typed. */
  found: readonly Cultivar[] | null;
}> = ({ plants, found }) => {
  const [params] = useSearchParams();
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const family = useMemo(() => buildFamily(plants), [plants]);
  const foundIds = useMemo(() => (found ? new Set(found.map(each => each.id)) : null), [found]);

  const links = useMemo<FamilyLinks>(() => {
    const to = (key?: 'home' | 'plant', value = '') => {
      const next = new URLSearchParams(params);
      ['home', 'plant', 'q'].forEach(each => next.delete(each));
      next.set('view', 'family');
      if (key) next.set(key, value);
      return `?${next}`;
    };
    return { toHome: home => to('home', home), toPlant: id => to('plant', id), toWhole: to() };
  }, [params]);

  const asked = params.get('plant');
  const plant = !found && asked && family.plants.has(asked) ? asked : null;
  const askedHome = params.get('home');
  const home = found ? null : plant ? family.drawnIn(plant) : HOMES.find(each => each.id === askedHome)?.id ?? null;

  // A home opened from the foot of the page starts at its top.
  const before = useRef(home);
  useEffect(() => {
    if (before.current === home) return;
    before.current = home;
    const node = box.current;
    if (node && !plant && node.getBoundingClientRect().top < 0) node.scrollIntoView({ block: 'start' });
  }, [box, home, plant]);

  const small = width < SMALL;
  const countIn = (id: string) => plants.filter(each => family.plants.get(each.id)?.home === id).length;
  const homeRows = (
    <ul className="plant-homes">
      {HOMES.map(each => (
        <li key={each.id}>
          <Link to={links.toHome(each.id)} aria-current={each.id === home ? 'true' : undefined}>
            <i aria-hidden style={{ background: homeColor(each.id) }} />
            <b>{each.name}</b>
            <NativeName plant={each} />
            <small>{countIn(each.id)}<span className="sr-only"> plants</span></small>
          </Link>
        </li>
      ))}
    </ul>
  );

  const names = (title: string, ids: string[], count?: (id: string) => string) => (
    <div className="plant-names">
      <h3 className={LABEL}>{title}</h3>
      <ul>{ids.map(id => <li key={id}><Link to={links.toPlant(id)}>{family.plants.get(id)!.name}{count && <small>{count(id)}</small>}</Link></li>)}</ul>
    </div>
  );
  const beside = found
    ? names('Found', found.map(each => each.id).filter(id => family.plants.has(id)))
    : names('The great parents', greatParents(family), id => `${family.children(id).length} children`);

  return (
    <div ref={box} className="plant-family">
      {width > 0 && !home && (
        <div className="plant-whole" data-wide={width >= WIDE || undefined} data-small={small || undefined}>
          <PlantRings family={family} width={width} small={small} found={foundIds} links={links} />
          <div className="beside-names">{small && !found ? homeRows : beside}</div>
          <div className="beside-key">
            <HowWeKnow />
            <p className="rings-say">Each ring out is one generation later.</p>
          </div>
        </div>
      )}
      {width > 0 && home && (
        <>
          <header>
            <Link to={links.toWhole} className="btn-secondary">Whole family</Link>
            <h2><span className="native brush" lang="zh" style={{ color: homeColor(home) }}>{homeCalled(home).native}</span>{homeCalled(home).name}</h2>
          </header>
          <div className="plant-opened" data-small={small || undefined}>
            <PlantRegister key={home} family={family} home={home} selected={plant} width={width} small={small} links={links} />
            <aside>
              {plant && !small && <PlantCard family={family} id={plant} links={links} />}
              <HowWeKnow />
            </aside>
          </div>
          {homeRows}
        </>
      )}
    </div>
  );
};

export default PlantFamilyView;
