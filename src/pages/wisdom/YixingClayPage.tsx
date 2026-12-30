/**
 * /wisdom/yixing-clay. The Yixing clays on their wheel. Choosing one is a step
 * (?clay=duan-ni): its slices light, its words open, and the shop's teapots
 * whose own record names that clay stand under it, with its photographs, facts
 * and stories (YixingClayStory). Before one is chosen, the page helps a person
 * find theirs (YixingClayGuide).
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ThumbImage } from '../../components/shared/ThumbImage';
import { YixingClayFacts, YixingClayFrame, YixingClayWheel } from '../../components/shared/YixingClayWheel';
import { usePublicProducts } from '../../hooks/usePublicProducts';
import { publicProductToInventoryItem } from '../../lib/adapters';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { yixingTeapotClay } from '../../wisdom/teawareClay';
import { YIXING_CLAY_WORDS } from '../../wisdom/yixingClayWords';
import { YIXING_CLAYS, yixingClayById, yixingClayHref } from '../../wisdom/yixingClays';
import { ClayFinder, ClayPairs, FiveClays } from './YixingClayGuide';
import { NamedParagraphs } from './NamedText';
import { ClayMuseum, ClaySources, ClayStorySections, ClayZoom, ownOfClay, useClayStories } from './YixingClayStory';
import { AXIS_INDENT, CELL, FACT, HoldingRow, IndexList, MEASURE, PAGE, SPACE, SectionHead, WisdomSubNav } from './wisdomShared';

const YixingClayPage: React.FC = () => {
  const [params] = useSearchParams();
  const top = useRef<HTMLDivElement>(null);
  const clay = yixingClayById(params.get('clay'));
  const stories = useClayStories();
  const words = clay && YIXING_CLAY_WORDS[clay.id];
  // A clay opened from further down the page starts at its top, and a link to a pair lands on it.
  // Back and Forward keep the place the reader left (useRouteScroll).
  // (The app's Routes take a location, so useNavigationType always answers POP here: an entry seen before is a return.)
  const { hash, key } = useLocation(), seen = useRef(new Set<string>()), shownClay = useRef(clay?.id);
  useEffect(() => {
    const returning = seen.current.has(key);
    seen.current.add(key);
    if (!returning && hash === '#compare') document.getElementById('compare')?.scrollIntoView({ block: 'start' });
    else if (!returning && shownClay.current !== clay?.id) top.current?.scrollIntoView({ block: 'start' });
    shownClay.current = clay?.id;
  }, [clay?.id, hash, key]);
  const { data: products } = usePublicProducts();
  const teapots = useMemo(() => (products ?? []).flatMap(product => {
    const item = publicProductToInventoryItem(product);
    const reading = item.category === 'ware' ? yixingTeapotClay(item) : undefined;
    return reading ? [{ item, clayId: reading.clay?.id }] : [];
  }), [products]);
  const shown = clay ? teapots.filter(teapot => teapot.clayId === clay.id) : teapots;
  const photo = shown.find(teapot => teapot.item.image)?.item.image;
  const title = clay ? `${clay.name}, ${clay.english}` : 'Yixing clay';

  return (
    <article className={PAGE}>
      <Helmet>
        <title>{`${title} · The Tea Wisdom Base · Teajia`}</title>
        <meta name="description" content="The clays of Yixing teapots by the colors they take in the fire: how each one feels, the teas people pour in it, and what has been tested." />
      </Helmet>
      <div className="yixing-page">
      <WisdomSubNav active="overview" />
      <div ref={top} className="mt-7 scroll-mt-16">
        <YixingClayFrame heading="h1" wheel={<YixingClayWheel links lit={clay} photo={photo} middle={clay?.chinese ?? '宜兴'} />}
          name={clay?.name ?? 'Yixing clay'} chinese={clay?.chinese ?? '宜兴'} english={clay?.english}>
          {clay ? <YixingClayFacts clay={clay} wheel />
            : <p className="yixing-panel__line">The colors Yixing clay takes in the fire. Choose one to read about it.</p>}
          {clay && <Link className="btn-secondary btn-words yixing-panel__go" to={yixingClayHref()}>See all the clays</Link>}
        </YixingClayFrame>
      </div>

      {!clay && <><ClayFinder /><FiveClays /><ClayPairs /></>}

      {words && (
        <section aria-label={`About ${clay.name}`} className={SPACE.section}>
          <SectionHead label={`About ${clay.name}`} />
          <NamedParagraphs texts={[words.opening]} own={ownOfClay(clay.id)} className={`${FACT} ${MEASURE} ${AXIS_INDENT}`} />
        </section>
      )}
      {clay && <ClayMuseum clay={clay} />}
      {clay && words?.teas && (
        <section aria-label="The teas for it" className={SPACE.section}>
          <SectionHead label="The teas for it" />
          <dl className={`${MEASURE} ${AXIS_INDENT}`}>
            {words.teas.map(({ label, text }) => (
              <div key={label} className="[&+&]:mt-4">
                <dt className={CELL}>{label}</dt>
                <dd className="m-0"><NamedParagraphs texts={[text]} own={ownOfClay(clay.id)} className={`${FACT} m-0`} /></dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {clay && stories && <ClayStorySections clay={clay} stories={stories} />}

      {shown.length > 0 && (
        <section aria-label="Teapots" className={SPACE.section}>
          <SectionHead label={clay ? 'Teapots in this clay' : 'Yixing teapots in the shop'} />
          <ul className="yixing-pots">
            {shown.map(({ item }) => (
              <li key={item.id}>
                <Link to={buildPublicProductHref({ id: item.id, slug: item.slug })}>
                  {item.image && <ThumbImage src={item.image} size={300} alt="" />}
                  <span>{item.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="All the clays" className={SPACE.section}>
        <SectionHead label="All the clays" />
        {!clay && stories ? <ClayZoom stories={stories} /> : <ul className="yixing-names">
          {YIXING_CLAYS.map(entry => (
            <li key={entry.id}>
              <Link to={yixingClayHref(entry.id)} aria-current={entry.id === clay?.id ? 'true' : undefined}>{entry.name}</Link>
            </li>
          ))}
        </ul>}
      </section>

      <section aria-label="Old teapots" className={SPACE.section}>
        <SectionHead label="Old teapots" />
        <IndexList>
          <HoldingRow to="/wisdom/yixing-pots" name="Old Yixing teapots" note="Where they were found, how far they traveled, who copied them, and what they sell for now." />
        </IndexList>
      </section>

      {clay && <ClaySources clay={clay} stories={stories} />}
      </div>
    </article>
  );
};

export default YixingClayPage;
