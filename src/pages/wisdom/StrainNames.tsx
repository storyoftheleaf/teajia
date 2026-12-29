/**
 * The bushes a tea type is picked from: the ones a person is likely to meet, widest made first, each
 * with the story of its name; then the rarer ones; then every name on record, folded away by scent.
 * Only Phoenix Dancong has such lists (data/tea-wisdom-source/dancong-stories.json and
 * dancong-names.json); any other type shows nothing. A bush with its own page links to it.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AXIS_INDENT, CELL_CLASS, FACT, MEASURE, NAME_CLASS, QUIET_LINK, RULE_FULL, SPACE } from './frame';
import { SectionHead } from './wisdomShared';

interface StrainName { name: string; native?: string; meaning?: string; plant?: string }
interface StrainGroup { id: string; label: string; native: string; meaning?: string; names: StrainName[] }
interface StrainStory extends StrainName { named: string; story: string; source: string }
interface StrainLists { common: StrainStory[]; rarer: StrainStory[]; groups: StrainGroup[] }

const LISTS: Record<string, () => Promise<StrainLists>> = {
  dancong: async () => {
    const [stories, names] = await Promise.all([
      import('../../../data/tea-wisdom-source/dancong-stories.json'),
      import('../../../data/tea-wisdom-source/dancong-names.json'),
    ]);
    return { ...stories.default, groups: names.default };
  },
};

const NAMED_FOR: Record<string, string> = {
  scent: 'Named for its scent',
  leaf: 'Named for its leaf',
  tree: 'Named for its tree',
  place: 'Named for a place',
  story: 'Named by a story',
};

const FOLD = 'min-h-tap py-2.5 flex items-baseline gap-3 flex-wrap cursor-pointer list-none group [&::-webkit-details-marker]:hidden';
const FOLD_NAME = `${NAME_CLASS} text-tea-text group-hover:text-tea-gold-lt transition-colors`;

const BushName: React.FC<{ entry: StrainName }> = ({ entry }) => (
  <span className={`${NAME_CLASS} text-tea-text`}>
    {entry.plant
      ? <Link to={`/wisdom/cultivar/${entry.plant}`} className={`${QUIET_LINK} tap-target`}>{entry.name}</Link>
      : entry.name}
  </span>
);

const StoryList: React.FC<{ id: string; label: string; entries: StrainStory[] }> = ({ id, label, entries }) => (
  <section id={id} className={SPACE.section} aria-labelledby={`${id}-heading`}>
    <SectionHead id={`${id}-heading`} label={label} count={entries.length} />
    <ol className={`${AXIS_INDENT} list-none m-0 p-0`}>
      {entries.map(entry => (
        <li key={entry.name} className={`${RULE_FULL} py-4 min-w-0 break-words lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-x-8`}>
          <div>
            <BushName entry={entry} />
            <span className={`${NAME_CLASS} text-tea-text-dim ml-3`}>{entry.native}</span>
            <span className={`${CELL_CLASS} text-tea-text-sec block mt-1`}>{entry.meaning}</span>
            <span className={`${CELL_CLASS} text-tea-text-sec block`}>{NAMED_FOR[entry.named]}</span>
          </div>
          <div className="mt-2 lg:mt-0">
            <p className={`${FACT} ${MEASURE} m-0`}>{entry.story}</p>
            <span className={`${CELL_CLASS} text-tea-text-sec block mt-1.5`}>From {entry.source}</span>
          </div>
        </li>
      ))}
    </ol>
  </section>
);

const StrainNames: React.FC<{ typeId: string }> = ({ typeId }) => {
  const [lists, setLists] = useState<StrainLists | null>(null);
  useEffect(() => {
    let live = true;
    setLists(null);
    LISTS[typeId]?.().then(found => { if (live) setLists(found); }).catch(() => {});
    return () => { live = false; };
  }, [typeId]);
  if (!lists) return null;

  return (
    <>
      <StoryList id="bushes" label="The ones you will meet" entries={lists.common} />
      <StoryList id="rarer-bushes" label="Rarer, if you find them" entries={lists.rarer} />
      <section id="names" className={SPACE.section} aria-labelledby="strain-names-heading">
        <SectionHead id="strain-names-heading" label="Every name, by scent" count={lists.groups.reduce((sum, group) => sum + group.names.length, 0)} />
        <details className={`${AXIS_INDENT} ${RULE_FULL}`}>
          <summary className={FOLD}>
            <span className={FOLD_NAME}>Open the full list</span>
            <span className={`${CELL_CLASS} text-tea-text-sec`}>mostly single trees, named for a family or a village</span>
          </summary>
          {lists.groups.map(group => (
            <details key={group.id} className={RULE_FULL}>
              <summary className={FOLD}>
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
        </details>
      </section>
    </>
  );
};

export default StrainNames;
