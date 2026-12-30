/**
 * The deeper words on /wisdom/yixing-clay, from
 * data/tea-wisdom-source/yixing-clay-stories.json (loaded after the page):
 * a chosen clay's photographs, facts, how to know it, stories and the clays
 * tied to it; and, before one is chosen, every clay as names to zoom into.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import NamesZoom from '../../components/shared/NamesZoom';
import { claySurface, museumCard, museumClays, museumFired, museumRock, pairKey, pairsWith } from '../../wisdom/yixingClayGuide';
import { YIXING_CLAY_WORDS } from '../../wisdom/yixingClayWords';
import { YIXING_CLAYS, YIXING_CLAY_PATH, yixingClayById, yixingClayHref, type YixingClay } from '../../wisdom/yixingClays';
import { clayMention } from '../../wisdom/reference/mentions';
import { NamedParagraphs } from './NamedText';
import type { ClayFact } from './YixingClayGlance';
import ClayGlance from './YixingClayGlance';
import { AXIS_INDENT, CELL, FACT, FOLD, FOLD_NAME, FoldMark, MEASURE, QUIET_LINK, SPACE, SectionHead, ZoomThread } from './wisdomShared';
import { NAME_CLASS, RULE_FULL } from './frame';
import './yixing-clay-guide.css';

interface ClayStory {
  hook: string; rarer?: boolean; color: string; known: string[][]; names?: string[][];
  facts: ClayFact[]; story: string[]; more: { title: string; text: string[] }[];
  sources: { name: string; href?: string }[];
}
export interface ClayStories { clays: Record<string, ClayStory>; threads: { name: string; names: Record<string, string> }[] }

/** Null until they arrive. The page stands without them. */
export function useClayStories(): ClayStories | null {
  const [stories, setStories] = useState<ClayStories | null>(null);
  useEffect(() => {
    let live = true;
    import('../../../data/tea-wisdom-source/yixing-clay-stories.json')
      .then(file => { if (live) setStories(file.default as unknown as ClayStories); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return stories;
}

export const ClayMuseum: React.FC<{ clay: YixingClay }> = ({ clay }) => {
  const pieces = museumClays(clay.id);
  if (!pieces.length) return null;
  return (
    <section aria-label="The real clay" className={SPACE.section}>
      <SectionHead label="The real clay" />
      <p className={`${FACT} ${MEASURE} m-0 mb-4`}>At the China Yixing Ceramics Museum. The rock is on the left, and pieces of it after firing are on the right.</p>
      <ul className="clay-museum">
        {pieces.map(piece => (
          <li key={piece.id}>
            <div>
              <img src={museumRock(piece.id)} alt={`${piece.english}, the rock`} loading="lazy" />
              <img src={museumFired(piece.id)} alt={`${piece.english}, after firing`} loading="lazy" />
            </div>
            <p>{piece.english} <span lang="zh">{piece.chinese}</span><br /><span>{piece.from}{piece.note && `. ${piece.note}`}</span></p>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** On a clay's page Da Hong Pao is the clay of that name, never the tea. */
export const ownOfClay = (id: string) => [clayMention(id), 'da-hong-pao'];
const Paragraphs: React.FC<{ text: string[]; clay: string }> = ({ text, clay }) => (
  <NamedParagraphs texts={text} own={ownOfClay(clay)} className={`${FACT} m-0 [&+p]:mt-3`} />
);

export const ClayStorySections: React.FC<{ clay: YixingClay; stories: ClayStories }> = ({ clay, stories }) => {
  const told = stories.clays[clay.id];
  const ties = stories.threads.filter(thread => clay.id in thread.names);
  const pairs = pairsWith(clay.id);
  return (
    <>
      {told.facts.length > 0 && (
        <section aria-label="The clay at a glance" className={SPACE.section}>
          <SectionHead label="The clay at a glance" />
          <ClayGlance clay={clay.id} facts={told.facts} />
        </section>
      )}
      <section aria-label="How to know it" className={SPACE.section}>
        <SectionHead label="How to know it" />
        <dl className="clay-known">
          <div><dt>Where the color comes from</dt><dd>{told.color}</dd></div>
          {told.known.map(([label, words]) => <div key={label}><dt>{label}</dt><dd>{words}</dd></div>)}
        </dl>
        {pairs.map(pair => {
          const other = yixingClayById(pair.a === clay.id ? pair.b : pair.a);
          return (
            <Link key={pairKey(pair)} to={`${YIXING_CLAY_PATH}?compare=${pairKey(pair)}#compare`} className={`${FACT} ${QUIET_LINK} min-h-tap mt-3 flex items-center w-fit`}>
              {clay.name} and {other?.name}, side by side
            </Link>
          );
        })}
      </section>
      <section aria-label="Its story" className={SPACE.section}>
        <SectionHead label="Its story" />
        <div className={`${MEASURE} ${AXIS_INDENT}`}><Paragraphs text={told.story} clay={clay.id} /></div>
        {told.more.length > 0 && (
          <div className={`${AXIS_INDENT} mt-6`}>
            {told.more.map(({ title, text }) => (
              <details key={title} className={`${RULE_FULL} group/story`}>
                <summary className={FOLD}>
                  <span className={`${FOLD_NAME} flex-1 min-w-0`}>{title}</span>
                  <FoldMark className="group-open/story:rotate-180" />
                </summary>
                <div className={`${MEASURE} pb-5`}><Paragraphs text={text} clay={clay.id} /></div>
              </details>
            ))}
          </div>
        )}
      </section>
      {told.names && (
        <section aria-label="Other names for it" className={SPACE.section}>
          <SectionHead label="Other names for it" />
          <dl className="clay-aka">
            {told.names.map(([name, chinese, words]) => <div key={name}><dt>{name} {chinese && <span lang="zh">{chinese}</span>}</dt><dd>{words}</dd></div>)}
          </dl>
        </section>
      )}
      {ties.length > 0 && (
        <section aria-label="Clays that share something with it" className={SPACE.section}>
          <SectionHead label="Clays that share something with it" />
          <div className="clay-known">
            {ties.map(thread => (
              <div key={thread.name}>
                <h3 className={`${NAME_CLASS} text-tea-text m-0`}>{thread.name}</h3>
                <p className={`${FACT} m-0 mt-1`}>{clay.name}: {thread.names[clay.id]}.</p>
                <ul className="list-none m-0 p-0">
                  {Object.entries(thread.names).filter(([id]) => id !== clay.id).map(([id, part]) => (
                    <li key={id} className={`${FACT} mt-1`}><Link to={yixingClayHref(id)} className={`${QUIET_LINK} tap-target`}>{yixingClayById(id)?.name}</Link>: {part}.</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
};

/** Every clay as names to go into. Each opens on the clay, then its story and what it shares with others. */
export const ClayZoom: React.FC<{ stories: ClayStories }> = ({ stories }) => {
  const clays = useMemo(() => [...YIXING_CLAYS.filter(clay => !stories.clays[clay.id].rarer), ...YIXING_CLAYS.filter(clay => stories.clays[clay.id].rarer)], [stories]);
  const items = useMemo(() => clays.map(clay => ({ id: clay.id, name: clay.name, native: clay.chinese, meaning: clay.english })), [clays]);
  const kin = useCallback((id: string) => stories.threads.filter(thread => id in thread.names).flatMap(thread => Object.keys(thread.names)).filter(other => other !== id), [stories]);
  return (
    <NamesZoom items={items} kin={kin} label="All the clays" page={(id, go) => {
      const told = stories.clays[id], clay = yixingClayById(id);
      const [piece] = museumClays(id), surface = claySurface(id);
      const ties = stories.threads.filter(thread => id in thread.names).slice(0, 2);
      return [
        <>
          <p className={`${FACT} text-tea-text m-0`}>{told.hook}</p>
          {piece
            ? <div className="clay-zoom__pictures"><img src={museumRock(piece.id)} alt={`${clay?.name} as rock`} /><img src={museumCard(piece)} alt={`${clay?.name} after firing`} /></div>
            : surface && <div className="clay-zoom__pictures"><img src={surface} alt={`The color ${clay?.name} fires to`} /></div>}
          <p className={`${FACT} m-0 mt-3`}>{YIXING_CLAY_WORDS[id]?.opening}</p>
          <Link to={yixingClayHref(id)} className={`${FACT} ${QUIET_LINK} min-h-tap inline-flex items-center`}>Everything on {clay?.name}</Link>
        </>,
        <>
          <h3 className="font-display text-ui-26 font-normal text-tea-text m-0 mb-2 max-lg:mt-6">The story</h3>
          <Paragraphs text={told.story} clay={id} />
          {ties.map(thread => (
            <ZoomThread key={thread.name} title={thread.name} name={clay?.name ?? ''} part={thread.names[id]} mark=":"
              others={Object.entries(thread.names).filter(([other]) => other !== id)
                .map(([other, part]) => ({ name: yixingClayById(other)?.name ?? other, part, go: () => go(other) }))} />
          ))}
        </>,
      ];
    }} />
  );
};

/** The short list and the stories' own, once each. */
export const ClaySources: React.FC<{ clay: YixingClay; stories: ClayStories | null }> = ({ clay, stories }) => {
  const seen = new Set<string>();
  const sources = [...(YIXING_CLAY_WORDS[clay.id]?.sources ?? []), ...(stories?.clays[clay.id].sources ?? [])]
    .filter(({ name, href }) => { const key = name.replace(' (summary read)', ''); if (seen.has(key)) return false; seen.add(key); return true; });
  if (!sources.length) return null;
  return (
    <section aria-label="Sources" className={SPACE.section}>
      <SectionHead label="Sources" />
      <ul className={`list-none m-0 p-0 ${MEASURE} ${AXIS_INDENT}`}>
        {sources.map(source => (
          <li key={source.name} className={`${CELL} py-1.5`}>
            {source.href ? <a className={`${QUIET_LINK} tap-target`} href={source.href}>{source.name}</a> : source.name}
          </li>
        ))}
      </ul>
    </section>
  );
};
