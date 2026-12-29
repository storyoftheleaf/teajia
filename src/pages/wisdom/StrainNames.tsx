/**
 * The plants a tea type is picked from, near the top of its page: the ones a person is likely to meet,
 * widest made first, as names to zoom into (`NamesZoom`), with the rarer ones added on a tap and every
 * name on record folded under them. Each page opens with the leaf, then what is known of its taste and
 * its old tree, then the story and the trees its story touches. The same can be read as a plain list,
 * where a much bigger story opens on its beginning, with Read more for the rest. The lists live in data/tea-wisdom-source/
 * (*-stories.json, and dancong-names.json); a type without one shows nothing. A bush with its own
 * page links to it.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import NamesZoom, { type ZoomName } from '../../components/shared/NamesZoom';
import { CELL_CLASS, FACT, MEASURE, NAME_CLASS, QUIET_LINK, RULE_FULL, SPACE } from './frame';
import type PhoenixThreads from './PhoenixThreads';
import type { MountainThread } from './PhoenixThreads';
import { Fact, SectionHead } from './wisdomShared';
import { useStepParam } from '../../hooks/useStepParam';

interface StrainName { name: string; native?: string; meaning?: string; plant?: string }
interface StrainGroup { id: string; label: string; native: string; meaning?: string; names: StrainName[] }
/** `leaf` is what is unique about the plant itself; `facts` are [label, words] pairs, such as what people taste; `factsFrom` is where both come from. */
interface StrainStory extends StrainName { teaser?: string; metres?: number; leaf?: string; facts?: string[][]; factsFrom?: string; story: string; source: string }
/** `word` is what the plants are called on the page: trees, bushes. `heading` replaces "The bushes you will meet". */
interface StrainLists { word: string; heading?: string; common: StrainStory[]; rarer?: StrainStory[]; groups?: StrainGroup[]; threads?: MountainThread[]; Mountain?: React.ComponentType<{ name: string; metres: number }>; Threads?: typeof PhoenixThreads }

/** A story file that holds its own threads: JSON gives every thread its own shape, so its names are read as one kind here. */
const told = (file: Pick<StrainLists, 'common' | 'rarer'> & { threads: unknown }) => ({ ...file, threads: file.threads as MountainThread[] });

const LISTS: Record<string, () => Promise<StrainLists>> = {
  dancong: async () => {
    const [stories, names, threads, mountain, drawn] = await Promise.all([
      import('../../../data/tea-wisdom-source/dancong-stories.json'),
      import('../../../data/tea-wisdom-source/dancong-names.json'),
      import('../../../data/tea-wisdom-source/dancong-threads.json'),
      import('./PhoenixMountain'),
      import('./PhoenixThreads'),
    ]);
    return { word: 'trees', ...stories.default, groups: names.default, threads: threads.default as unknown as MountainThread[], Mountain: mountain.default, Threads: drawn.default };
  },
  yancha: async () => ({ word: 'bushes', ...told((await import('../../../data/tea-wisdom-source/yancha-stories.json')).default) }),
  'fujian-white': async () => ({ word: 'bushes', ...told((await import('../../../data/tea-wisdom-source/baicha-stories.json')).default), rarer: undefined }),
  'yunnan-white': async () => ({ word: 'trees', heading: 'The tree it comes from', common: (await import('../../../data/tea-wisdom-source/baicha-stories.json')).default.rarer }),
  tieguanyin: async () => ({ word: 'bushes', heading: 'Tie Guan Yin and its neighbours', ...told((await import('../../../data/tea-wisdom-source/minnan-stories.json')).default) }),
  'taiwan-oolong': async () => ({ word: 'bushes', ...told((await import('../../../data/tea-wisdom-source/taiwan-stories.json')).default) }),
};

const FOLD = 'min-h-tap py-2.5 flex items-baseline gap-3 cursor-pointer list-none group [&::-webkit-details-marker]:hidden';
const FOLD_NAME = `${NAME_CLASS} text-tea-text group-hover:text-tea-gold-lt transition-colors`;

const FoldMark: React.FC<{ className: string }> = ({ className }) => (
  <ChevronDown aria-hidden="true" size={16} className={`self-center shrink-0 text-tea-text-dim transition-transform motion-reduce:transition-none ${className}`} />
);

const BushName: React.FC<{ entry: StrainName }> = ({ entry }) => (
  <span className={`${NAME_CLASS} text-tea-text`}>
    {entry.plant
      ? <Link to={`/wisdom/cultivar/${entry.plant}`} className={`${QUIET_LINK} tap-target`}>{entry.name}</Link>
      : entry.name}
  </span>
);

/** Only a much bigger story opens on its beginning, with Read more for the rest (Adrian, 2026-12-29). */
const LONG_STORY_WORDS = 200;

const StoryText: React.FC<{ entry: StrainStory }> = ({ entry }) => {
  const [whole, setWhole] = useState(false);
  const paragraphs = entry.story.split('\n\n');
  const isLong = paragraphs.length > 1 && entry.story.split(/\s+/).length > LONG_STORY_WORDS;
  const shown = isLong && !whole ? paragraphs.slice(0, 1) : paragraphs;
  return (
    <div className={`${MEASURE} pb-5`}>
      {entry.leaf && <p className={`${FACT} m-0 mb-3`}>{entry.leaf}</p>}
      {entry.facts && (
        <div className="mb-4">
          {entry.facts.map(([label, words]) => <Fact key={label} label={label}>{words}</Fact>)}
        </div>
      )}
      {shown.map(paragraph => <p key={paragraph} className={`${FACT} m-0 [&+p]:mt-3`}>{paragraph}</p>)}
      {(!isLong || whole) && <span className={`${CELL_CLASS} text-tea-text-sec block mt-2`}>From {entry.source}{entry.factsFrom && `. The leaf and the tree: ${entry.factsFrom}`}</span>}
      <div className="flex flex-wrap items-center gap-x-6">
        {isLong && (
          <button type="button" aria-expanded={whole} aria-label={`${whole ? 'Read less' : 'Read more'} about ${entry.name}`}
            className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap`} onClick={() => setWhole(value => !value)}>
            {whole ? 'Read less' : 'Read more'}
          </button>
        )}
        {entry.plant && (
          <Link to={`/wisdom/cultivar/${entry.plant}`} className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap inline-flex items-center`}>
            {entry.name}, the plant
          </Link>
        )}
      </div>
    </div>
  );
};

/** Names to open in place. Two columns on a laptop, each its own list, so opening one moves only its column. */
const StoryFolds: React.FC<{ entries: StrainStory[] }> = ({ entries }) => {
  const half = Math.ceil(entries.length / 2);
  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-x-12 lg:items-start">
      {[entries.slice(0, half), entries.slice(half)].map((column, index) => (
        <ul key={index} className="list-none m-0 p-0 min-w-0">
          {column.map(entry => (
            <li key={entry.name} className={`${RULE_FULL} break-words`}>
              <details className="group/story">
                <summary className={FOLD}>
                  <span className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-3">
                    <span className={FOLD_NAME}>{entry.name}</span>
                    <span className={`${NAME_CLASS} text-tea-text-dim`}>{entry.native}</span>
                    <span className={`${CELL_CLASS} text-tea-text-sec ml-auto text-right`}>{entry.meaning}</span>
                  </span>
                  <FoldMark className="group-open/story:rotate-180" />
                </summary>
                <StoryText entry={entry} />
              </details>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
};

const idOf = (entry: StrainName) => entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** One bush's whole page inside the zoom: the leaf and the plant on the left, the story and its ties beside them. */
const strainPage = (entry: StrainStory, lists: StrainLists, go: (id: string) => void): [React.ReactNode, React.ReactNode] => {
  const { metres } = entry, { Mountain } = lists, all = [...lists.common, ...(lists.rarer ?? [])];
  const ties = (lists.threads ?? []).filter(thread => entry.name in thread.names);
  return [
    <>
      {entry.teaser && <p className={`${FACT} text-tea-text m-0`}>{entry.teaser}</p>}
      {entry.leaf && <p className={`${FACT} m-0 mt-3`}>{entry.leaf}</p>}
      {entry.facts?.map(([label, words], index) => <div key={label} className={index ? undefined : 'mt-3'}><Fact label={label}>{words}</Fact></div>)}
      {Mountain && metres && <Mountain name={entry.name} metres={metres} />}
    </>,
    <>
      <h3 className="font-display text-ui-26 font-normal text-tea-text m-0 mb-2 max-lg:mt-6">The story</h3>
      {entry.story.split('\n\n').map(paragraph => <p key={paragraph} className={`${FACT} m-0 [&+p]:mt-3`}>{paragraph}</p>)}
      <p className={`${CELL_CLASS} text-tea-text-dim m-0 mt-3`}>From {entry.source}{entry.factsFrom && `. The leaf and the tree: ${entry.factsFrom}`}</p>
      {entry.plant && <Link to={`/wisdom/cultivar/${entry.plant}`} className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap inline-flex items-center`}>{entry.name}, the plant</Link>}
      {ties.map(thread => (
        <div key={thread.name} className="break-inside-avoid mt-3">
          <h4 className={`${NAME_CLASS} text-tea-text m-0`}>{thread.name}</h4>
          <p className={`${CELL_CLASS} text-tea-text-sec m-0`}>
            {entry.name}, {thread.names[entry.name]}.{' '}
            {Object.entries(thread.names).filter(([name]) => name !== entry.name).map(([name, part]) => {
              const other = all.find(one => one.name === name);
              return other && <React.Fragment key={name}><span className="whitespace-nowrap"><button type="button" className="names-zoom-tie" onClick={() => go(idOf(other))}>{name}</button>,</span> {part}. </React.Fragment>;
            })}
          </p>
        </div>
      ))}
    </>,
  ];
};

const StrainNames: React.FC<{ typeId: string }> = ({ typeId }) => {
  const [lists, setLists] = useState<StrainLists | null>(null);
  const [withRarer, setWithRarer] = useState(false);
  const [asList, setAsList] = useState(false);
  const [, openName] = useStepParam('name');
  useEffect(() => {
    let live = true;
    setLists(null); setWithRarer(false);
    LISTS[typeId]?.().then(found => { if (live) setLists(found); }).catch(() => {});
    return () => { live = false; };
  }, [typeId]);
  const shown = useMemo(() => (lists ? [...lists.common, ...(withRarer ? lists.rarer ?? [] : [])] : []), [lists, withRarer]);
  const items = useMemo<ZoomName[]>(() => shown.map(entry => ({ id: idOf(entry), name: entry.name, native: entry.native, meaning: entry.meaning })), [shown]);
  const kin = useCallback((id: string) => {
    const name = shown.find(entry => idOf(entry) === id)?.name;
    return name ? (lists?.threads ?? []).filter(thread => name in thread.names).flatMap(thread => Object.keys(thread.names)).filter(other => other !== name).map(other => idOf({ name: other })) : [];
  }, [lists, shown]);
  // The names arrive after the page, so a link to them lands once they are here. Back and
  // Forward keep the place the reader left (useRouteScroll); a first load is a POP keyed 'default'.
  const navigationType = useNavigationType(), { key: entryKey } = useLocation();
  const returning = navigationType === 'POP' && entryKey !== 'default';
  useEffect(() => {
    const target = window.location.hash.slice(1);
    if (lists && !returning && ['bushes', 'names', 'threads'].includes(target)) document.getElementById(target)?.scrollIntoView();
  }, [lists]); // eslint-disable-line react-hooks/exhaustive-deps -- once per arrival of the names
  if (!lists) return null;
  const { word, heading, common, rarer = [], groups = [] } = lists;
  // One or two names leave nothing to give way, so they stay a list.
  const few = common.length + rarer.length < 3;
  // A tree picked under the list: the names above may have to grow first. They do, with the page held
  // where the person is, so that Back comes out to the same view.
  const openFromThreads = (name: string) => {
    const threadsTop = () => document.getElementById('threads')?.getBoundingClientRect().top ?? 0;
    const was = threadsTop();
    flushSync(() => { setAsList(false); if (rarer.some(entry => entry.name === name)) setWithRarer(true); });
    window.scrollBy({ top: threadsTop() - was, behavior: 'instant' });
    openName(idOf({ name }));
  };

  return (
    <>
    <section id="bushes" className={`${SPACE.section} scroll-mt-20`} aria-labelledby="bushes-heading">
      <SectionHead id="bushes-heading" label={heading ?? `The ${word} you will meet`} count={common.length} />
      {asList || few ? <StoryFolds entries={shown} /> : (
        <NamesZoom items={items} kin={kin} label={heading ?? `The ${word} you will meet`} onMissing={id => { const known = !withRarer && rarer.some(entry => idOf(entry) === id); if (known) setWithRarer(true); return known; }}
          page={(id, go) => strainPage(shown.find(entry => idOf(entry) === id) ?? shown[0], lists, go)} />
      )}
      {!few && <div className={`${RULE_FULL} flex flex-wrap items-center gap-x-6`}>
        {rarer.length > 0 && (
          <button type="button" id="rarer-bushes" aria-expanded={withRarer} className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap`} onClick={() => setWithRarer(value => !value)}>
            {withRarer ? `Hide the rarer ${word}` : `Show ${rarer.length} rarer ${word}`}
          </button>
        )}
        <button type="button" aria-pressed={asList} className={`${CELL_CLASS} ${QUIET_LINK} min-h-tap`} onClick={() => setAsList(value => !value)}>
          {asList ? 'Zoom into them' : 'Read them as a list'}
        </button>
      </div>}
      {groups.length > 0 && (
        <details id="names" className={`${RULE_FULL} group/more scroll-mt-20`}>
          <summary className={FOLD}>
            <span className={FOLD_NAME}>Every name, by scent</span>
            <span className={`${CELL_CLASS} text-tea-text-sec figures-tab ml-auto`}>{groups.reduce((sum, group) => sum + group.names.length, 0)}</span>
            <FoldMark className="group-open/more:rotate-180" />
          </summary>
          <div className="lg:pl-6">
            {groups.map(group => (
              <details key={group.id} className={RULE_FULL}>
                <summary className={`${FOLD} flex-wrap`}>
                  <span className={FOLD_NAME}>{group.label}</span>
                  <span className={`${NAME_CLASS} text-tea-text-dim`}>{group.native}</span>
                  {group.meaning && <span className={`${CELL_CLASS} text-tea-text-sec`}>{group.meaning}</span>}
                  <span className={`${CELL_CLASS} text-tea-text-sec figures-tab ml-auto`}>{group.names.length}</span>
                </summary>
                <ul className="list-none m-0 p-0 pb-5 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.names.map(entry => (
                    <li key={`${entry.name}-${entry.native ?? ''}`} className="min-w-0 break-words">
                      <BushName entry={entry} />
                      <span className={`${CELL_CLASS} text-tea-text-sec block`}>
                        {[entry.native, entry.meaning].filter(Boolean).join(' · ')}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </details>
      )}
    </section>
    {lists.Threads && lists.threads && <lists.Threads threads={lists.threads} trees={[...common, ...rarer]} go={openFromThreads} />}
    </>
  );
};

export default StrainNames;
